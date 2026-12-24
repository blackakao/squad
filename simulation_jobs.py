"""Persistent, single-worker battle jobs. Game data is snapshotted, never mutated."""
from datetime import datetime, timezone
import json
import math
from pathlib import Path
import re
import shutil
import subprocess
import threading
import time
import traceback
import uuid

ACTIVE = {"RUNNING", "CANCELLING"}
METRICS = ["winRate", "duration"] + [f"{metric}.{role}" for role in
    ("tank", "melee", "ranged", "healer", "special") for metric in ("dps", "hps")]


class SimulationError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def now():
    return datetime.now(timezone.utc).isoformat()


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def read_run(path):
    summary = path.with_name("summary.json")
    return read_json(summary if summary.is_file() else path)


def atomic_json(path, value):
    temp = path.with_name(path.name + "." + uuid.uuid4().hex + ".tmp")
    try:
        temp.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")
        for attempt in range(6):
            try:
                temp.replace(path)
                return
            except OSError as exc:
                if getattr(exc, "winerror", None) not in (5, 32, 33) or attempt == 5:
                    raise
                time.sleep(0.02 * (2 ** attempt))
    finally:
        try:
            temp.unlink(missing_ok=True)
        except OSError:
            pass


def parse_targets(markdown):
    result = {}
    for line in markdown.splitlines():
        if not line.strip().startswith("|"):
            continue
        cells = [s.strip() for s in line.split("|")[1:-1]]
        if not cells or cells[0] == "지표" or re.fullmatch(r"-+", cells[0]):
            continue
        if cells[0] not in METRICS or len(cells) != 3 or cells[0] in result:
            raise SimulationError("목표 표 형식을 확인해 주세요.")
        try:
            result[cells[0]] = [None if v == "미정" else float(v) for v in cells[1:]]
        except ValueError as exc:
            raise SimulationError("목표는 숫자 또는 미정이어야 합니다.") from exc
    validate_targets(result)
    return result


def validate_targets(targets):
    if not isinstance(targets, dict) or set(targets) != set(METRICS):
        raise SimulationError("목표 지표가 누락되었거나 잘못되었습니다.")
    for key, values in targets.items():
        if not isinstance(values, list) or len(values) != 2:
            raise SimulationError("목표 범위에는 최소와 최대가 필요합니다.")
        for v in values:
            if v is not None and (type(v) not in (int, float) or not math.isfinite(v)
                                  or v < 0 or (key == "winRate" and v > 100)):
                raise SimulationError("목표는 0 이상의 숫자이며 승률은 100 이하여야 합니다.")
        if all(v is not None for v in values) and values[0] > values[1]:
            raise SimulationError("목표 최솟값은 최댓값보다 클 수 없습니다.")


class SimulationJobs:
    def __init__(self, root, data_dir=None, storage=None, targets_path=None, legacy_dir=None):
        self.root = Path(root)
        self.data_dir = Path(data_dir or self.root / "data")
        self.storage = Path(storage or self.root / "balance/jobs")
        self.targets_path = Path(targets_path or self.root / "docs/balance/BALANCE_TARGETS.md")
        self.legacy_dir = Path(legacy_dir or self.root / "balance/results")
        self.lock = threading.RLock()
        self.jobs = {}
        self.process = None
        self.closed = False
        self.legacy_cache = {}
        self.storage.mkdir(parents=True, exist_ok=True)
        for path in self.storage.glob("*/job.json"):
            try:
                job = read_json(path)
                if job["simulationId"] != path.parent.name:
                    continue
                if job["status"] in ACTIVE:
                    job.update(status="FAILED", finishedAt=now(),
                               error="서버가 종료되어 실행이 중단되었습니다. 완료 전투 원본은 보존됩니다.")
                    # The worker may have completed immediately before shutdown.
                    result_path = path.parent / "result.json"
                    if result_path.exists():
                        run = read_run(result_path)
                        job.update(self._run_metadata(run))
                    else:
                        journal = path.parent / "battles.ndjson"
                        if journal.exists():
                            job["completed"] = sum(1 for line in journal.read_text(encoding="utf-8").splitlines()
                                                   if line.endswith("}"))
                    self._save_status(job)
                self.jobs[job["simulationId"]] = job
            except (OSError, ValueError, KeyError):
                continue

    def targets(self, values=None):
        with self.lock:
            markdown = self.targets_path.read_text(encoding="utf-8")
            current = parse_targets(markdown)
            if values is not None:
                validate_targets(values)
                lines = []
                for line in markdown.splitlines():
                    cells = [s.strip() for s in line.split("|")[1:-1]]
                    if cells and cells[0] in current:
                        line = "| " + cells[0] + " | " + " | ".join(
                            "미정" if v is None else format(v, ".12f").rstrip("0").rstrip(".")
                            for v in values[cells[0]]) + " |"
                    lines.append(line)
                temp = self.targets_path.with_suffix(".tmp")
                temp.write_text("\n".join(lines) + "\n", encoding="utf-8")
                temp.replace(self.targets_path)
                current = values
            return {"targets": current}

    def _snapshot(self):
        data = {name: read_json(self.data_dir / (name + ".json")) for name in
                ("characters", "categories", "items", "skills", "factions", "teams")}
        st_rules = self.data_dir / "st-rules.json"
        data["stRules"] = read_json(st_rules) if st_rules.exists() else []
        base_stats = self.data_dir / "base-stats.json"
        data["baseStats"] = read_json(base_stats) if base_stats.exists() else []
        rules = self.data_dir / "stat-rules.json"
        data["statRules"] = read_json(rules) if rules.exists() else []
        data["synergies"] = read_json(self.data_dir / "synergies.json") if (self.data_dir / "synergies.json").exists() else []
        data["runes"] = read_json(self.data_dir / "runes.json") if (self.data_dir / "runes.json").exists() else []
        if any(not isinstance(value, list) for value in data.values()):
            raise SimulationError("게임 데이터는 배열이어야 합니다.")
        data["entities"] = [read_json(path) for path in sorted((self.data_dir / "entities").glob("*.json"))]
        if any(action.get("summon") for skill in data["skills"] for action in skill.get("actions", [])):
            raise SimulationError("기존 소환 데이터를 게임의 스킬 관리에서 먼저 이전해 주세요.")
        return data

    @staticmethod
    def settings(values):
        if not isinstance(values, dict):
            raise SimulationError("실행 설정은 객체여야 합니다.")
        rules = {"count": (100, 1, 10000), "teamSize": (3, 1, 10), "seed": (12345, 0, 4294967295),
                 "maxSeconds": (600, 1, 3600), "width": (400, 100, 4000),
                 "height": (300, 100, 4000), "minSamples": (30, 1, 10000), "workers": (0, 0, 8)}
        result = {}
        for key, (default, low, high) in rules.items():
            value = values.get(key, default)
            if type(value) is not int or not low <= value <= high:
                raise SimulationError(f"{key}: {low}~{high} 범위의 정수를 입력해 주세요.")
            result[key] = value
        if "focus" in values:
            focus = values["focus"]
            if not isinstance(focus, dict):
                raise SimulationError("집중 분석 설정이 필요합니다.")
            checked = {}
            for key, default, low, high in (("characterId", -1, 0, 100000), ("candidateLimit", 100, 1, 200), ("repeats", 3, 1, 1000)):
                value = focus.get(key, default)
                if type(value) is not int or not low <= value <= high:
                    raise SimulationError(f"집중 분석 {key}: {low}~{high} 정수를 입력해 주세요.")
                checked[key] = value
            for key in ("varyStats", "varySkills", "varyEquipment"):
                value = focus.get(key, True)
                if type(value) is not bool:
                    raise SimulationError("스킬/장비 변경 여부는 참/거짓이어야 합니다.")
                checked[key] = value
            if "teamSize" in focus:
                size = focus["teamSize"]
                if type(size) is not int or size not in (1, 3, 10):
                    raise SimulationError("집중 분석 규모는 1, 3, 10 중 선택해 주세요.")
                checked["teamSize"] = size
            result.update(focus=checked, teamSize=checked.get("teamSize", 1))
        return result

    def focus_preview(self, values):
        settings = self.settings(values)
        if "focus" not in settings:
            raise SimulationError("집중 분석 설정이 필요합니다.")
        node = shutil.which("node")
        if not node:
            raise SimulationError("Node.js 22.8 이상이 필요합니다.", 503)
        data = self._snapshot()
        if len(data["characters"]) < 2 or settings["focus"]["characterId"] >= len(data["characters"]):
            raise SimulationError("분석 캐릭터와 상대 캐릭터가 필요합니다.")
        try:
            completed = subprocess.run([node, str(self.root / "balance/simulator/focus-preview.cjs")],
                input=json.dumps({"settings": settings, "inputSnapshot": data}), capture_output=True,
                text=True, encoding="utf-8", timeout=30, cwd=self.root,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        except subprocess.TimeoutExpired as exc:
            raise SimulationError("후보 생성 시간이 초과되었습니다. 후보 수를 줄여 주세요.") from exc
        if completed.returncode:
            raise SimulationError(completed.stderr[:1000] or "후보 생성에 실패했습니다.")
        return json.loads(completed.stdout)

    def start(self, values):
        settings = self.settings(values)
        with self.lock:
            if self.closed:
                raise SimulationError("서버가 종료 중입니다.", 503)
            if any(job["status"] in ACTIVE for job in self.jobs.values()):
                raise SimulationError("이미 실행 중인 테스트가 있습니다.", 409)
            node = shutil.which("node")
            if not node:
                raise SimulationError("전투 테스트에는 Node.js 22.8 이상이 필요합니다. 설치 후 서버를 다시 시작해 주세요.", 503)
            data = self._snapshot()
            if settings.get("focus") and settings["focus"]["characterId"] >= len(data["characters"]):
                raise SimulationError("분석 캐릭터를 찾을 수 없습니다.")
            if len(data["characters"]) < 2 * settings["teamSize"]:
                raise SimulationError("양 팀을 편성할 캐릭터 수가 부족합니다.")
            markdown = self.targets_path.read_text(encoding="utf-8")
            parse_targets(markdown)
            job_id = "simulation_" + datetime.now().strftime("%Y%m%d_%H%M%S_") + uuid.uuid4().hex[:8]
            directory = self.storage / job_id
            directory.mkdir()
            atomic_json(directory / "request.json", {"settings": settings, "inputSnapshot": data, "targetMarkdown": markdown})
            job = {"simulationId": job_id, "startedAt": now(), "finishedAt": None, "status": "RUNNING",
                   "settings": settings, "completed": 0, "total": settings["count"], "elapsedSeconds": 0,
                   "error": None, "resultUrl": f"/api/simulations/{job_id}/result"}
            self._save(job)
            self.jobs[job_id] = job
            try:
                with (directory / "error.log").open("w", encoding="utf-8") as errors:
                    process = subprocess.Popen([node, str(self.root / "balance/simulator/worker.cjs"), str(directory)],
                        cwd=self.root, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=errors,
                        text=True, encoding="utf-8", creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
                self.process = process
                threading.Thread(target=self._monitor, args=(job_id, process), daemon=True).start()
            except OSError as exc:
                job.update(status="FAILED", finishedAt=now(), error=f"실행기를 시작하지 못했습니다: {exc}")
                self._save_status(job)
            return dict(job)

    def _save(self, job):
        atomic_json(self.storage / job["simulationId"] / "job.json", job)

    def _save_status(self, job):
        # Metadata failure must not close the worker's progress pipe. The next
        # update retries; result.json remains authoritative after a restart.
        previous = job.pop("persistenceWarning", None)
        try:
            self._save(job)
        except OSError as exc:
            job["persistenceWarning"] = f"작업 상태 저장 지연: {exc}"
            if previous is None:
                try:
                    with (self.storage / job["simulationId"] / "error.log").open("a", encoding="utf-8") as errors:
                        errors.write(job["persistenceWarning"] + "\n")
                except OSError:
                    pass

    @staticmethod
    def _run_metadata(run):
        return {"status": run.get("status", "COMPLETED"), "finishedAt": run.get("finishedAt"),
                "completed": run["summary"]["battles"], "elapsedSeconds": run["elapsedSeconds"],
                "dataHash": run["dataHash"], "engineHash": run["engineHash"], "gitRevision": run["gitRevision"],
                "averageDuration": run["summary"]["duration"]["average"], "error": run.get("error"),
                "workers": run.get("settings", {}).get("workers", 1)}

    def _monitor(self, job_id, process):
        directory = self.storage / job_id
        failure = None
        try:
            for line in process.stdout:
                event = json.loads(line)
                if event.get("type") == "progress":
                    with self.lock:
                        self.jobs[job_id].update({key: event[key] for key in ("completed", "total", "elapsedSeconds")})
                        self.jobs[job_id]["workers"] = event.get("workers", 1)
                        self._save_status(self.jobs[job_id])
            code = process.wait()
            if code or not (directory / "result.json").exists():
                raise RuntimeError(f"실행기가 종료되었습니다 (exit {code}).")
            update = self._run_metadata(read_run(directory / "result.json"))
        except Exception as exc:
            failure = str(exc)
            with (directory / "error.log").open("a", encoding="utf-8") as errors:
                traceback.print_exc(file=errors)
            update = {"status": "FAILED", "finishedAt": now(), "error": failure + " 개발 로그를 확인해 주세요."}
            details = (directory / "error.log").read_text(encoding="utf-8", errors="replace")
            actionable = next((line for line in details.splitlines() if line.startswith("Error:")), None)
            if actionable:
                update["error"] = actionable[:500] + " · 개발 로그에서 상세 내용을 확인할 수 있습니다."
            journal = directory / "battles.ndjson"
            if journal.exists():
                # A crash may occur after journaling but before the next progress message.
                update["completed"] = sum(1 for line in journal.read_text(encoding="utf-8").splitlines()
                                          if line.endswith("}"))
            update["elapsedSeconds"] = (datetime.now(timezone.utc) -
                datetime.fromisoformat(self.jobs[job_id]["startedAt"])).total_seconds()
        finally:
            if process.stdin:
                process.stdin.close()
            if process.stdout:
                process.stdout.close()
            with self.lock:
                self.jobs[job_id].update(update)
                self._save_status(self.jobs[job_id])
                if self.process is process:
                    self.process = None

    def cancel(self, job_id):
        with self.lock:
            job = self.get(job_id)
            if job_id in self.jobs and job["status"] in ACTIVE:
                (self.storage / job_id / "cancel").touch()
                self.jobs[job_id]["status"] = "CANCELLING"
                self._save_status(self.jobs[job_id])
                return dict(self.jobs[job_id])
            return job

    def _legacy(self):
        entries = {}
        for path in self.legacy_dir.glob("*.json"):
            try:
                stamp = path.stat().st_mtime_ns
                cached = self.legacy_cache.get(path.name)
                if not cached or cached[0] != stamp:
                    run = read_json(path)
                    job_id = "legacy_" + path.stem
                    job = {"simulationId": job_id, "startedAt": run["startedAt"], "settings": run["settings"],
                           "total": run["settings"]["count"], "resultUrl": f"/api/simulations/{job_id}/result",
                           **self._run_metadata(run)}
                    self.legacy_cache[path.name] = (stamp, job)
                entries[self.legacy_cache[path.name][1]["simulationId"]] = self.legacy_cache[path.name][1]
            except (OSError, ValueError, KeyError, TypeError):
                continue
        return entries

    def list(self):
        with self.lock:
            jobs = list({**self._legacy(), **self.jobs}.values())
            return {"jobs": sorted(jobs, key=lambda j: j["startedAt"], reverse=True),
                    "activeId": next((j["simulationId"] for j in jobs if j["status"] in ACTIVE), None)}

    def get(self, job_id):
        with self.lock:
            job = self.jobs.get(job_id) or self._legacy().get(job_id)
            if not job:
                raise SimulationError("실행 기록을 찾을 수 없습니다.", 404)
            return dict(job)

    def delete(self, job_id):
        with self.lock:
            job = self.get(job_id)
            if job["status"] in ACTIVE:
                raise SimulationError("진행 중인 테스트는 삭제할 수 없습니다. 먼저 중단해 주세요.", 409)
            if job_id in self.jobs:
                directory = self.storage / job_id
                if directory.is_symlink() or directory.resolve().parent != self.storage.resolve():
                    raise SimulationError("잘못된 기록 경로입니다.", 400)
                # Only this known job directory is removed; game data is separate.
                shutil.rmtree(directory)
                del self.jobs[job_id]
            else:
                stem = job_id.removeprefix("legacy_")
                paths = [self.legacy_dir / (stem + suffix) for suffix in (".json", ".md")]
                if any(p.is_symlink() or p.resolve().parent != self.legacy_dir.resolve() for p in paths):
                    raise SimulationError("잘못된 기록 경로입니다.", 400)
                for path in paths:
                    path.unlink(missing_ok=True)
                self.legacy_cache.pop(stem + ".json", None)
            return {"deleted": job_id}

    def file(self, job_id, kind):
        self.get(job_id)  # Only known IDs can resolve paths.
        if kind not in ("json", "markdown", "log", "journal"):
            raise SimulationError("알 수 없는 결과 형식입니다.", 404)
        if job_id in self.jobs:
            path = self.storage / job_id / {"json": "result.json", "markdown": "report.md",
                                           "log": "error.log", "journal": "battles.ndjson"}[kind]
        elif kind in ("json", "markdown"):
            path = self.legacy_dir / (job_id.removeprefix("legacy_") + (".json" if kind == "json" else ".md"))
        else:
            raise SimulationError("이 실행에는 해당 파일이 없습니다.", 404)
        if not path.is_file():
            raise SimulationError("결과 파일이 아직 없거나 생성되지 않았습니다.", 404)
        return path

    def export_analysis(self, job_id):
        from simulation_export import analysis_zip
        path = self.file(job_id, "json")
        request = path.with_name("request.json")
        if job_id in self.jobs and request.is_file() and path.with_name("summary.json").is_file():
            run = read_run(path)
            snapshot = read_json(request).get("inputSnapshot")
        else:
            run = read_json(path)
            snapshot = run.get("inputSnapshot")
        return analysis_zip(job_id, run, snapshot or {})

    def result(self, job_id):
        path = self.file(job_id, "json")
        run = read_run(path) if job_id in self.jobs else read_json(path)
        # Dashboard responses exclude the large immutable input and per-battle traces.
        return {**{key: value for key, value in run.items() if key not in ("inputSnapshot", "results", "targetMarkdown")},
                "simulationId": job_id, "targets": parse_targets(run.get("targetMarkdown") or
                    self.targets_path.read_text(encoding="utf-8")),
                "targetSource": "snapshot" if run.get("targetMarkdown") else "current"}

    def close(self):
        with self.lock:
            self.closed = True
            for job in self.jobs.values():
                if job["status"] in ACTIVE:
                    (self.storage / job["simulationId"] / "cancel").touch()
            if self.process and self.process.stdin and not self.process.stdin.closed:
                self.process.stdin.close()

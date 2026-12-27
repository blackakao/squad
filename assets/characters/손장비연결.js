/** V17. Call after AnimationMixer.update; bind root-space skinned equipment once. */
import * as THREE from '../vendor/three/build/three.module.js';

const shortName = name => String(name).split(':').pop();
export function readHandEquipmentProfile(root) {
  if (!root) return null;
  const object = root.scene || root;
  let profile = object.userData?.handEquipmentProfile || root.userData?.handEquipmentProfile;
  object.traverse?.(node => { profile ||= node.userData?.handEquipmentProfile; });
  if (!profile) throw new Error('17차 손장비 프로필이 없습니다. 교체한 GLB를 다시 불러오세요.');
  return profile;
}

/** The meshes are authored in root space: never parent the scene/mesh to LeftHand/RightHand. */
export function bindHandEquipmentToBase(baseRoot, equipmentRoot) {
  const root = equipmentRoot.scene || equipmentRoot;
  const profile = readHandEquipmentProfile(equipmentRoot);
  const baseBones = new Map();
  baseRoot.traverse(node => {
    if (node.isSkinnedMesh) {
      for (const bone of node.skeleton.bones) baseBones.set(shortName(bone.name), bone);
    }
  });
  if (!baseBones.size) throw new Error('베이스 골격을 찾을 수 없습니다.');
  const tasks = [];
  root.traverse(node => {
    if (!node.isSkinnedMesh) return;
    const source = node.skeleton;
    const bones = source.bones.map(bone => {
      const base = baseBones.get(shortName(bone.name));
      if (!base) throw new Error(`베이스에 관절이 없습니다: ${bone.name}`);
      return base;
    });
    // Validate before mutating: matching names alone are insufficient for another gender/rig.
    const reference = [];
    baseRoot.traverse(obj => {
      if (!obj.isSkinnedMesh) return;
      obj.skeleton.bones.forEach((bone, i) => {
        reference.push([bone, obj.skeleton.boneInverses[i]]);
      });
    });
    bones.forEach((bone, index) => {
      const inverse = reference.find(([candidate]) => candidate === bone)?.[1];
      if (!inverse) throw new Error(`역바인드 행렬이 없습니다: ${bone.name}`);
      const error = Math.max(...inverse.elements.map((v, i) => Math.abs(v - source.boneInverses[index].elements[i])));
      if (error > 0.002) throw new Error('성별 또는 바인드 자세가 다른 장비입니다. 같은 베이스용 장비를 선택하세요.');
    });
    tasks.push({node, bones, inverses: source.boneInverses.map(m => m.clone()), bind: node.bindMatrix.clone()});
  });
  if (!tasks.length) throw new Error('스킨 장비 메시가 없습니다.');
  baseRoot.add(root);
  root.updateMatrixWorld(true);
  for (const task of tasks) {
    task.node.bind(new THREE.Skeleton(task.bones, task.inverses), task.bind);
    task.node.frustumCulled = false;
  }
  root.userData.handEquipmentProfile = profile;
  root.userData.boundToBaseV17 = true;
  return root;
}

export function createHandEquipmentController(baseRoot) {
  let main = null, off = null;
  const morphMeshes = [];
  // Construct before adding equipment; only base hand morphs are controlled.
  baseRoot.traverse(node => {
    if (node.morphTargetDictionary && node.morphTargetInfluences) {
      if ('Grip_Right' in node.morphTargetDictionary && 'Grip_Left' in node.morphTargetDictionary) morphMeshes.push(node);
    }
  });
  if (!morphMeshes.length) throw new Error('쥐기 모프가 있는 베이스를 먼저 불러오세요.');
  const get = root => root ? readHandEquipmentProfile(root) : null;
  return {
    setEquipment({mainHand = null, offHand = null} = {}) {
      const newMain = get(mainHand), newOff = get(offHand);
      if (newMain && !/RightHand$/.test(newMain.bone)) throw new Error('오른손 장비가 아닙니다.');
      if (newOff && !/LeftHand$/.test(newOff.bone)) throw new Error('왼손 장비가 아닙니다.');
      main = newMain; off = newOff;
      this.updateAfterMixer('대기');
    },
    resolveClipName(requested) {
      if (!main && !off) return requested;
      return ({대기:'무장_대기',걷기:'무장_걷기',달리기:'무장_달리기'})[requested] || requested;
    },
    updateAfterMixer(clipName = '') {
      let right = main?.requiredGripWeight ?? 0;
      let left = off?.requiredGripWeight ?? 0;
      const kind = main?.kind;
      // kind is added to the profile below by the generator. Secondary grips are action-aware.
      if (!off && ['sword_2h','mace_2h','crossbow'].includes(kind)) left = 0.95;
      if (!off && kind === 'bow' && clipName === '활_발사') left = 0.7;
      for (const mesh of morphMeshes) {
        mesh.morphTargetInfluences[mesh.morphTargetDictionary.Grip_Right] = right;
        mesh.morphTargetInfluences[mesh.morphTargetDictionary.Grip_Left] = left;
      }
      return {right,left};
    },
    // Recreate after replacing the base model; do not retain old meshes/bones.
    dispose() { main = null; off = null; morphMeshes.length = 0; }
  };
}

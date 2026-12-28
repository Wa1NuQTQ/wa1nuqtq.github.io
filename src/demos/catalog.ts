/** 仅公开输入规格和交付物。服务端也读取这里的限制。 */
export const catalog = {
  onecap: {
    name: 'OneCap',
    post: 'projects/onecap',
    title: '单张照片重建头模',
    input: '1 张照片',
    output: '带头发和材质的三维头模',
    hint: '正面看向相机，头发和下巴都留在画面里。光线均匀，眼睛不要被遮住。',
    count: 1,
    fileMiB: 10,
    bundle: 'head.glb',
  },
  swiftcap: {
    name: 'SwiftCap',
    post: 'papers/swiftcap',
    title: '多视角重建人脸',
    input: '8 张照片',
    output: '人脸网格和漫反射贴图',
    hint: '同一人、同一表情，拍摄正脸和左右不同角度。选一张清晰的正脸作为第一张。',
    count: 8,
    fileMiB: 10,
    bundle: 'face.zip',
  },
  eyegaze: {
    name: 'EyeGaze',
    post: 'projects/eyegaze',
    title: '记录双眼运动',
    input: '1 段视频',
    output: '标注视频、九宫格和角度表',
    hint: '正面拍摄，先直视镜头停留一秒，再看向不同方向。尽量保持头部不动，确保双眼清晰。结果仅供观察。',
    count: 1,
    fileMiB: 64,
    bundle: 'review.zip',
  },
} as const

export type Project = keyof typeof catalog
export const projects = Object.keys(catalog) as Project[]
export const photoMP = 24
export const videoSeconds = 60
export const retentionHours = 24

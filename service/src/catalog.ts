/** 仅公开输入规格和交付物。服务端也读取这里的限制。 */
export const catalog = {
  onecap: {
    name: 'OneCap',
    post: 'projects/onecap',
    title: '三维头模重建',
    path: '/',
    stages: [['references', '生成参考图'], ['geometry', '重建几何'], ['material', '生成材质'], ['hair', '眼睛与头发'], ['export', '打包模型']],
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
    title: '多视角人脸重建',
    path: '/swiftcap/',
    stages: [['loading', '加载模型'], ['crops', '定位人脸'], ['views', '对齐视角'], ['mesh', '重建人脸'], ['texture', '整理贴图'], ['export', '打包模型']],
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
    title: '双眼视线估计',
    path: '/eyegaze/',
    stages: [['loading', '加载模型'], ['tracking', '跟踪人脸'], ['eyes', '定位双眼'], ['pose', '拟合头姿'], ['angles', '估计视线'], ['drawing', '绘制视线'], ['export', '导出视频']],
    input: '1 段视频',
    output: '标注双眼视线的 MP4 视频',
    hint: '镜头正对人脸，保持双眼清晰可见。尽量避开镜片反光和强逆光。',
    count: 1,
    fileMiB: 64,
    bundle: 'gaze.mp4',
  },
} as const

export type Project = keyof typeof catalog
export const projects = Object.keys(catalog) as Project[]
export const photoMP = 24
export const videoSeconds = 60
export const retentionHours = 24

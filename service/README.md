# OneCap 独立服务

[个人站](https://wa1nuqtq.github.io/demos/) 只放成片和「使用 OneCap」外链。独立站处理照片、积分和任务，管理页只在本机开放。当前只上线 OneCap。

## 充值

用户点击「我的积分」领取或导入使用码。余额不足时，页面按当前选项填入差额，也可手动改成其他积分数。「复制充值信息」只复制 **8 位充值编号**、积分和金额，用户通过个人 QQ `2188726251` 私聊充值。完整使用码可以查看和删除模型，只有用户自己保存。群 `1078771742` 仅用于交流。两个号码在 [contact.ts](src/contact.ts) 配置。

在 Walnut 目录启动管理页。

```sh
corepack pnpm demo admin
```

远程使用时，把下面的 `gpu` 换成 SSH 主机别名，在个人电脑执行端口转发，再打开服务端终端打印的完整管理链接。

```sh
ssh -N -L 4324:127.0.0.1:4324 gpu
```

1. 输入 8 位编号，按回车。系统会刷新列表并打开对应账户。
2. 填**新增积分**或点快捷额度，核对编号、应收金额和新余额。比如余额 20，收到 10 元，就填 100，余额变为 120。赠送和纠错分别用「赠送」「调账」。
3. 通过 QQ 核实已到账，建议填收款单号，再点「核对充值」「确认充值」。可复制回执发给用户。服务不会自动收款，也不会主动发消息。
4. 用户回到工作台时自动刷新，也可在「我的积分」里手动刷新。下次充值继续使用同一编号。

重复提交同一请求只记一笔。手动输入相同收款单号会被拦截。若未填单号且浏览器中断，重新充值前请先查看流水。管理链接每次启动都会更换，用完点「锁定」并关闭终端。不要把管理链接发给访客，也不要把 4324 端口接入隧道。

## 计费和照片

1 元兑换 10 积分。收费按输入视角计算。修改 [pricing.ts](src/pricing.ts) 后重新构建独立站并重启访客端和管理端。提交时服务端校验照片数量、视角和报价，旧报价要求刷新后重新确认。

| 视角 | 上传顺序 | 积分 | 对应金额 |
| --- | --- | ---: | ---: |
| 单图 | 正面 | 80 | 8 元 |
| 双图 | 正面加左侧或右侧 | 90 | 9 元 |
| 三视图 | 正面、左侧、右侧各一张 | 100 | 10 元 |
| 横向三联图 | 一张等宽拼图，选左正右或正左右 | 100 | 10 元 |

左右以鼻尖指向画面的方向为准。独立照片可拖入对应位置，也可在空白工作台按顺序一次选择。JPG 或 PNG 每张不超过 10 MiB，短边至少 256 像素，长边不超过 10000 像素，最多 2400 万像素。三联图宽度至少 768 像素。本站旋转到正确朝向、缩短超出 4096 像素的长边并去除元数据。

- 入队时预留积分，余额不能调低到预留额以下。每个码同时最多 1 个任务，全站最多排队或运行 6 个。交付文件检查通过后扣除任务入队时的价格。查询、下载或删除不再扣分，删除也不会返还积分。
- 失败释放预留。中断或失败的外部调用可能已经计费，该码会暂停并标记「待核账」。按任务编号核对外部账单后再恢复。进程重启后仅继续排队任务，不自动重跑中断任务。
- 首次启动新版服务会将旧 OneCap 账本按每次 80 积分换算一次，包括余额、历史和占用。使用码不变。停用的 SwiftCap 和 EyeGaze 仍以次数计量。升级前先停掉管理进程，等队列清空，停止访客服务，用 SQLite 备份后再启动新版。

## 运行和进度

使用 Node.js 24 和仓库锁定的 pnpm。首次使用将 [配置样例](../.env.example) 复制到仓库根目录的 `.env.demo`。启用 OneCap 需要 `WALNUT_PROJECTS=onecap` 和 `WALNUT_PAID_IMAGES=yes`。访客服务和管理进程应使用同一个 `WALNUT_STATE`。生产环境已有服务进程时无需重复启动。

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm demo:build
corepack pnpm demo
```

未设置 `WALNUT_ORIGIN` 时访问 <http://127.0.0.1:4323/>。部署时可用 `WALNUT_DIST` 指向仓库外的独立目录，先复制 `service/dist/` 中的 `_astro/` 和 `onecap.svg`，再原子替换 `index.html`。个人站单独运行 `corepack pnpm build`。

如需提供 Blender 工程和静态 FBX，先在 Walnut 仓库根目录运行以下命令，再启动访客服务。转换环境与 OneCap 推理环境相互独立。

```sh
python3.11 -m venv ../.walnut-demos/blender
../.walnut-demos/blender/bin/python -m pip install -r service/requirements-blender.txt
```

自定义路径用 `WALNUT_BLENDER_PYTHON` 指向解释器的绝对路径。启动时未检测到兼容的导出器，网页会隐藏这两项。FBX 的相对路径处理依赖 Blender 4.5.3 的导出接口。升级时同步检查 [导出脚本](blender_export.py) 和 [启动探测](native.mjs)，用可信的头模或全身 GLB 运行 `../.walnut-demos/blender/bin/python -I -B service/tests/blender_check.py /path/to/head.glb`，核对网格、UV、法线、贴图和路径。

[启动适配代码](algorithms.mjs) 每次从 `WALNUT_ONECAP_DIR`（默认 `../OneCap`）直接执行该项目的 `./onecap run`。多图附加 `--left`、`--right` 或 `--triptych`。模型、推理环境、密钥均由 OneCap 项目维护。只改算法实现，新任务直接使用新版本。如果更改命令参数、阶段输出、启动所需文件或 `head.glb` 的位置，需同步更新服务适配和测试。

访客提交前需同意将人像和参考图交给 OpenAI Images 处理。当前通常产生 3 次付费请求。双图的主图如果被识别为与第二张同侧，可能需要第 4 次请求，用户仍按双图固定价扣分。费用从服务端配置的 API 账户支付。

「我的任务」显示当前码的任务。前台任务页每 2 秒查询进度，后台每 12 秒查询。参考图数量来自已完成的生图回执，阶段来自 OneCap 实际输出。原始日志、内部地址和回执不会返回浏览器。刷新时自动恢复进行中的任务。结果可用 WebGL 2 查看并下载 GLB。

## 预览和交付

首页用博客已公开的合成人像和旋转成片展示效果。点左下角的原图对照正面重建，选择「对比」可拖动白模与材质的分界。播放或拖动时才加载转台，开启省流量或无法播放 H.264 时改用 36 个角度的 WebP。「全身模板」可以旋转、缩放和换色。

更换 144 帧转台视频后，在仓库根目录同步生成轻量转台。每个角度包含同一视角的白模和材质。

```bash
ffmpeg -i public/images/OneCap/gnm-turntable.mp4 -an \
  -vf 'select=not(mod(n\,4)),scale=768:384:flags=lanczos,tile=4x9' \
  -frames:v 1 -c:v libwebp -quality 84 service/src/media/turntable-angles.webp
```

选图支持文件选择、拖放和粘贴。多张独立照可拖动交换位置，手机上点照片后选择新位置。确认提交前只在本地预览。任务阶段和参考图完成数来自服务端，只有最终头模生成后才展示本人的三维结果。

**建议先保存原始头模 GLB。** 服务器保留结果 24 小时。需要 Blender 工程或 FBX 时，请在任务到期或删除前导出。之后可用「打开本地头模」重新打开 OneCap 原始 GLB（不超过 256 MiB），文件留在本机。预览、换装、重新导出都不扣积分。没有 WebGL 2 也可下载模型，转换较大的发丝网格时建议使用桌面浏览器。

- 上传前可在「选择格式」中多选，当前标签页记住偏好。打开任务后可以改选、全选或取消。单个独立文件直接下载，带配套文件的选项和多选结果都打包成一个 ZIP，共享同一份外部贴图。「皮肤 OBJ」「去发 OBJ」仅限头模，后者需要双眼网格。
- 拖动旋转，滚轮或双指缩放，右键拖动或双指平移，双击复位。「视图」可以调整光照、背景和相机方向，查看当前可见网格的顶点数、三角面数。「材质」「白模」「线框」「法线」「对比」只影响预览和透明 PNG 快照。线框和对比左半侧隐藏发丝。模型带有头发时，可选择是否在 GLB、Blender 工程、分件 OBJ 和 PLY 中保留头发。
- 「对照图」并排显示照片和三维结果。提交页保留本次所选文件的临时引用，切换独立照片时同步调整相机。离开任务或刷新后需重新从本机选择，选作对照的照片不上传。
- 「贴图」支持单独保存。点图放大至原始尺寸，拖动查看细节。在皮肤的不同通道间切换时保留同一处 UV 位置。拆分通道与 PBR 下载共用同一套逻辑。
- 全身模式把重建头部搭配固定姿势的着装模板，可调身高（150–195 cm）、体型和外套颜色。身高从鞋底量到头顶，不含发型。手部颜色取自皮肤底色贴图。衣领附近将头模肩部收进衣内，头身仍是独立网格。身体、衣服和身高均由模板或用户设置提供，不能用于量体，没有骨骼、动画或可直接打印的封闭表面。
- 只有头模原件用于重新编辑。全身场景、体型、颜色和导出副本不会存入任务，离开页面前请自行下载。网页不向访客提供拟合参数、原图或算法缓存。

| 交付物 | 适合的用途 | 包含的内容 |
| --- | --- | --- |
| [GLB](https://www.khronos.org/gltf/) | 网页展示、保留材质 | 默认头模原样下载。全身版追加衣服和身体，保留灯光、眼睛透射层和皮肤 PBR 材质 |
| Blender 工程 | 场景精修 | 内嵌贴图，按头部、眼睛、口腔、发丝、灯光等分组。皮肤合并接缝重合点，保留 UV 和法线 |
| [OBJ 与 MTL](https://docs.blender.org/manual/en/4.4/files/import_export/obj.html) | Blender 等软件二次编辑 | ZIP 内含分件网格、法线、UV、MTL 与原图。解压后保持相对路径，部分软件会忽略发色或透射效果 |
| 头部表面 OBJ | 只处理皮肤拓扑 | 只在头模模式下可选。坐标完全相同的顶点共享一个位置索引，UV 独立编号，保留三角面顺序，不带眼球、口腔、发丝和材质 |
| 去发 OBJ | 面部拟合 | 只保留皮肤、双眼和底色，附 MTL，可作为 MetaHuman 等工具的拟合参考。没有模板拓扑或绑定 |
| 静态 FBX | 游戏素材 | 去除发丝、角膜和泪线，内嵌皮肤底色、法线和双眼底色，另附贴图。导入引擎后需检查材质。无骨骼、蒙皮和表情绑定 |
| [PLY](https://www.paulbourke.org/dataformats/ply/) | 几何分析 | 二进制三角网格，把底色采样到顶点，略过透明角膜与泪线。没有高光或法线贴图 |
| PBR 贴图 | 材质绘制 | 保留模型内嵌原图和通道说明。若有 ORM_Specular 贴图，另将遮蔽、粗糙度、金属度、镜面强度拆为四张灰度 PNG。头发的顶点色不在贴图里 |
| PNG | 保存当前取景 | 三维预览就绪后，可单独「存图」或加入下载包，透明背景，长边 1800 像素 |

### 格式和拓扑的区别

OneCap 使用 [GNM Head](https://github.com/google/GNM/blob/main/gnm/shape/README_HEAD.md) 拟合，实际交付的是经过拆件、UV 展开并加入其他几何的静态场景。文件中的顶点序号不能直接当作原始模板编号。[FLAME](https://flame.is.tue.mpg.de/) 和 [SMPL-X](https://smpl-x.is.tue.mpg.de/) 各自定义了形状空间、表情或姿态参数。换文件格式不会建立这些模型的顶点对应关系。

[VRM 的人形骨骼规范](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/humanoid.md)、[Unity 的人形动画映射](https://docs.unity3d.com/es/current/Manual/ConfiguringtheAvatar.html)和 [Unreal 的骨骼网格导入流程](https://dev.epicgames.com/documentation/en-us/unreal-engine/fbx-skeletal-mesh-pipeline-in-unreal-engine)都涉及骨骼层级或骨骼映射。当前静态模板没有蒙皮权重，因此没有提供可驱动角色。[Apple Quick Look](https://developer.apple.com/quick-look-gallery/) 使用的 USDZ 也未列入当前交付格式。

[身体模板](src/body.ts)、[头颈对齐](src/model.ts)、[场景拼装](src/assemble.ts)和[格式转换](src/exports.worker.ts)均在 Walnut 中实现。切换视角、换装和下载不再调用 OneCap。本地头模仅在浏览器处理。在线任务选择 Blender 工程或 FBX 时，浏览器只发送任务凭据和装配选项，Walnut 在私有临时目录中读取该任务的原始 GLB 并转换。传输结束、取消或任务到期后清理临时副本。其余转换和 ZIP 打包均在浏览器中完成。

## 数据和部署

- 完整使用码保存在独立站的 HttpOnly Cookie，路径限定为 `/api/claim`，有效期 365 天。换设备、清理浏览器、退出或更换域名后，用原码登录。每个 IP 每小时最多新领 5 个，全站每小时最多 150 个。
- 任务结束后清理输入和中间文件，结果保留 24 小时，可提前删除。本站无法代替第三方清理其持有的数据。任务元数据保留约 30 天。充值记录长期写入私有账本。请勿把 `../.walnut-demos/`、日志、权重或密钥放进 Git 或站点目录。
- [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) 只转发访客端口 4323。保留 Host 和 HTTPS 转发头，禁用缓存和脚本改写。`WALNUT_ORIGIN` 填准确的 HTTPS 源地址，不带末尾斜杠。配置后只接受该地址。
- 临时网址更换时，同步修改 `.env.demo` 的 `WALNUT_ORIGIN` 和[部署工作流](../.github/workflows/deploy.yml)里的 `PUBLIC_DEMO_URL`，重启访客服务并重新发布博客。仓库变量同名时优先。未设置网址时博客只展示成片。
- `corepack pnpm demo:test` 使用临时目录、模拟执行器和回环端口，覆盖积分、迁移、上传、进度和结果隔离，不发起付费生图。
- 执行 `corepack pnpm demo:build` 后运行 `node --test service/tests/studio.browser.mjs`。需要 Playwright Chromium。浏览器测试在临时账本中领取码、充值、提交合成色块并下载测试网格，不依赖生产数据和推理环境。

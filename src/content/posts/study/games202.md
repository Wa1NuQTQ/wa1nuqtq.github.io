---
title: "GAMES202 学习笔记"
published: 2026-09-07
updated: 2026-12-27
description: "实时阴影、环境光照与全局光照，微表面着色、实时光线追踪与降噪，以及渲染管线中的采样和光照计算。"
tags: [GAMES202]
toc: true
draft: true
---

[闫令琪 · GAMES202 高质量实时渲染 · 2021 年春季](https://sites.cs.ucsb.edu/~lingqi/teaching/games202.html)

## 第 1 讲 · 实时渲染概述

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_01.pdf)

### 帧率与帧时间

[课件给出的几个指标](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_01.pdf#page=9)里，我觉得最容易忽略的是交互性。事先渲染好的视频也可以每秒播放 60 帧。一旦挪动场景里的杯子，下一帧里杯子的位置、桌上的阴影和旁边勺子上的倒影都得跟着变。

在分析性能时，把帧率换算成每帧时间更直观。

| 帧率 | 30 fps | 60 fps | 90 fps | 120 fps |
| --- | ---: | ---: | ---: | ---: |
| 每帧用时 | 33.3 ms | 16.7 ms | 11.1 ms | 8.3 ms |

同样多出 30 fps，从 30 到 60 要省 16.7 ms，从 90 到 120 只要省 2.8 ms。反过来，平均帧率达标也可能卡顿。假如奇数帧用 8 ms，偶数帧用 25 ms，平均有 60.6 fps，但每隔一帧就赶不上 60 Hz 的刷新间隔。

时间上的稳定性也会影响画质。静止的阴影边缘略糊一点可能看不出来，相机一动，边缘在亮暗之间跳变就很显眼。后面几讲讲到的时间滤波能缓解闪烁，也会引入新问题。比如杯子移开后，如果还沿用上一帧的颜色，桌上就会留下杯子的残影。

### 降分辨率能省下的开销

一张 $1920\times1080$ 的画面约有 207 万个像素。每秒 60 帧，只给每个像素查一次阴影，也要每秒做约 1.24 亿次查询。为了柔和边缘，每次查周围 16 个位置，比较次数就接近每秒 20 亿。这里还没算一处被多个三角形反复覆盖，或场景里同时亮着几盏灯。

先用低分辨率渲染、再[上采样](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_01.pdf#page=18)能减少其中一部分开销。从 1080p 降到 540p，像素数只剩四分之一，顶点数和阴影图分辨率却可以完全不变。

假设原来一帧 20 ms，只有 12 ms 和像素数成正比。降分辨率花 $8+12/4=11$ ms，再用 2 ms 重建高分辨率图像，最终帧率是 $1000/13\approx77$ fps。原先的 50 fps 提高了约一半，离四倍还差得远。

### 可编程管线

从[固定功能管线](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_01.pdf#page=45)到[可编程着色器](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_01.pdf#page=55)，顶点怎么变形、材质怎样反射光都可以自己写。比如用骨骼矩阵更新顶点位置，在片元着色器里根据粗糙度和观察方向算高光。三角形的覆盖、插值、深度测试等仍有专门的硬件处理。

看[几代实时渲染的画面](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_01.pdf#page=46)时，可以想想一张截图里分辨不出来的事。桌布上杯子底下的一团阴影，完全可以事先画在贴图里。只有移动杯子，才能看出这块阴影到底有没有随遮挡关系更新。

### 预计算与重光照

![同一组餐具在四种环境光下的渲染结果](/images/games202/01-overview/p58-relighting.png)
*固定几何和视点，只改变入射光。桌上的阴影、高光和反射都会跟着变。 [第 1 讲 · p.58](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_01.pdf#page=58)*

[这组餐具](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_01.pdf#page=58)只换了照明，几何、材质和视点都没变。把环境贴图划成若干块，每次只让第 $j$ 块以单位亮度发光，记录像素 $p$ 的响应 $T_j(p)$。由于光传输是线性的，在色调映射、显示编码之前，换一张环境贴图只需要用各块的新亮度 $L_j$ 重新加权。

$$
I(p)=\sum_j T_j(p)L_j
$$

左窗单独亮时桌面的读数是 0.3，右窗单独亮时是 0.1。把左窗调到两倍，右窗调到一半，结果就是 $2\times0.3+0.5\times0.1=0.65$。阴影、反射等复杂作用都可以包含在这组响应里。[预计算光传输](https://graphics.stanford.edu/papers/allfreqmat/)要解决的一个问题，就是环境分得很细时，怎样不为每个像素存下这么长的一张表。

把环境分成 $64\times32$ 块，画面还是 $1920\times1080$。只考虑一个颜色通道，每个响应存一个 32 位浮点数，这张表就要约 15.8 GiB。若一块磨砂桌面在相邻方向上的响应非常接近，能不能只留几个数，描述它朝哪一边亮、变化得有多快？第 6 讲的球谐函数就用来做这件事。

### 实时光线追踪

![跑车和室内场景的低采样率光线追踪预览](/images/games202/01-overview/p59-ray-tracing.png)
*少量光线就能给出反射和间接光的线索，单帧的采样噪声仍然很明显。 [第 1 讲 · p.59](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_01.pdf#page=59)*

用光栅化找到相机看到的表面，再从勺子表面沿镜面反射方向发一条光线。即使窗户在相机画面之外，也能出现在勺子的倒影里。

换成磨砂表面，反射来自一片方向。[课件中的交互式光线追踪](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_01.pdf#page=59)每个像素只采很少的样本，单帧看起来噪声明显，还得借用相邻像素和前几帧的样本来降噪。

看[课程安排](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_01.pdf#page=11)时，可以按场景中变化的量来分辨哪些结果还能用。

| 只改变一件事 | 可以沿用什么 | 需要重新判断什么 |
| --- | --- | --- |
| 相机移动 | 固定光源看到的深度 | 哪些表面现在可见，反射方向变到哪里 |
| 灯的位置移动 | 静止相机看到的几何 | 光到表面的遮挡、角度和距离 |
| 杯子移动 | 材质本身的反射规律 | 新的接触阴影、刚露出的桌面和周围的反射 |
| 勺子由光亮变磨砂 | 形状不变时的几何可见性 | 更宽的一片方向里有哪些光会被反到眼睛里 |

## 第 2 讲 · 渲染管线、着色语言与渲染方程

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_02.pdf)

### 图形管线与透视校正插值

![图形管线中顶点、三角形、片元和像素的变化](/images/games202/02-pipeline/p05-pipeline.png)
*顶点经变换后按索引或顺序组装成图元。光栅化确定图元覆盖的采样位置，片元着色和深度测试决定最后写入的结果。 [第 2 讲 · p.5](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_02.pdf#page=5)*

顶点着色器把模型空间中的位置变换到裁剪空间。用列向量表示这一变换，得到

$$
p_{\rm clip}=PVMp_{\rm model}.
$$

模型矩阵 $M$ 把物体放进世界，观察矩阵 $V$ 把场景变换到相机坐标系，投影矩阵 $P$ 决定视野。裁剪之后做透视除法，再经过视口变换，顶点才有屏幕上的位置。

光栅化时，屏幕坐标用于判断三角形覆盖了哪些采样点。这里有个容易混淆的地方。用屏幕上的重心坐标做插值，能直接得到三维表面上的纹理坐标吗？

两块一样长的地砖从脚下向远处铺开。中间那道砖缝把它们的总长平分，投到屏幕上，近处的砖却显得更长。若直接在屏幕上对纹理坐标做线性插值，砖缝就会被画在线段的中点。

透视校正仍用屏幕上的插值权重。对纹理坐标 $u$，分别插值 $u/w$ 和 $1/w$，再把前者除以后者。这里的 $w$ 是裁剪坐标的第四个分量。假设近、远两端的 $u$ 分别为 0 和 1，$w$ 分别为 1 和 3。在屏幕中点，两端的权重各占一半，得到

$$
u=\frac{(0/1+1/3)/2}{(1/1+1/3)/2}=\frac14.
$$

屏幕上走了一半，在地面上才走了全长的四分之一。反过来，砖缝应该落在屏幕线段从近到远的 $3/4$ 处。代回去，$u=\frac{(3/4)/3}{1/4+(3/4)/3}=1/2$，正好是两块砖的分界。

### OpenGL 的绘制与帧缓冲

[OpenGL](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_02.pdf#page=13) 里的一次绘制命令（draw call）和一遍渲染（pass）很容易混在一起。比如分两次提交杯子和桌子的顶点、索引，仍然可以在同一个 pass 里画完。两次绘制共用相机的观察矩阵、投影矩阵和输出目标。

改用光源的视角、把深度写到一张纹理里，就是另一个 pass。画相机视角时查询这张纹理，就能知道光从灯照向片元时，最先遇到哪一层表面。

[帧缓冲对象](https://webglfundamentals.org/webgl/lessons/webgl-render-to-texture.html)记录本次绘制把数据写到哪些附件。颜色可以写进一张纹理，深度可以写进另一张。切换帧缓冲时还要检查视口大小。假设阴影图是 $1024\times1024$，窗口是 $1600\times900$，第二遍还沿用第一遍的视口，顶点投影即使完全正确，画面也铺不满窗口。

| 一次渲染 | 相机用谁的矩阵 | 写到哪里 | 下一遍需要什么 |
| --- | --- | --- | --- |
| 从灯看 | 光源的 $P_LV_L$ | 离屏深度纹理 | 最近遮挡表面的深度 |
| 从眼睛看 | 相机的 $P_CV_C$ | 屏幕或另一张颜色纹理 | 着色后的场景颜色 |
| 全屏后处理 | 覆盖屏幕的图元 | 显示目标 | 作为最后输出 |

只生成阴影图时，杯子是蓝是红通常无关紧要，形状和深度得对。若有一片用透明度贴图裁出轮廓的叶子，第一遍也要按相同规则舍弃透明部分，否则投下来的会是整块矩形的影子。

### GLSL 中的数据传递

[两套常见的接口和着色语言](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_02.pdf#page=23)分别是 OpenGL 与 GLSL、Direct3D 与 HLSL。GLSL 的 fragment shader 对应 HLSL 的 pixel shader。这里仍要区分片元和像素，一个像素可能有多个三角形产生的片元，深度测试会剔除其中被遮挡的片元。

以课程作业里的 WebGL 1.0 着色器为例，光源位置在一次绘制中保持不变，每个顶点的法线却各不相同。它们通过不同的方式送进着色器。

| 数据 | 作用范围 | 例子 |
| --- | --- | --- |
| `attribute` | 随顶点变化 | 位置、法线、纹理坐标 |
| `uniform` | 一次绘制中共享 | 变换矩阵、光源位置、纹理采样器 |
| `varying` | 顶点着色器写出，插值后交给片元着色器 | 着色点的位置、法线和纹理坐标 |

顶点和片元着色器分别[编译，再链接](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_02.pdf#page=24)。比如顶点着色器传出 `vec2`，片元着色器却把同名的 `varying` 声明为 `vec3`，两段可以各自编译通过，链接时才会发现类型对不上。

#### 片元里的坐标系

计算光照时，位置、法线和光照方向要在同一坐标系里。单位法线经过插值后，长度通常小于 1，点乘之前要重新归一化。检查法线时，可以直接把 $\tfrac12(\mathbf n+\mathbf 1)$ 当成 RGB 输出，三个分量就从 $[-1,1]$ 映到了 $[0,1]$。

以一盏灯为例，光源的观察投影矩阵 $P_LV_L$ 是 `uniform`。顶点着色器用它乘世界坐标，得到随顶点变化的四维坐标，把这个坐标作为 `varying` 传下去。在片元里再除以自己的 $w$，就能查第一遍的深度图。太早在顶点处除掉光源的 $w$，相机那一遍的插值就无法普遍还原出正确的光源投影。

这里有两个 $w$。相机的 $w_C$ 参与透视校正，决定片元对应三角形上的哪个点。光源的 $w_L$ 用于把这个点投到阴影图上。前面那段地砖在屏幕中点的空间权重为 $3/4,1/4$。设两端的光源裁剪坐标 $(x_L,w_L)$ 分别是 $(0,1)$ 和 $(3,3)$。

| 计算顺序 | 中间结果 | 光源的 NDC 横坐标 |
| --- | --- | ---: |
| 先插值再除 | $(3/4,3/2)$ | $1/2$ |
| 先除再按相同权重插值 | 两端为 0 和 1 | $1/4$ |

宽度为 1024 的阴影图上，这两个结果差了 $1024\times(1/2-1/4)/2=128$ 个纹素。最容易漏掉这个错误的情况恰好是正交光源，两个端点的 $w_L$ 都是 1，除法和插值可以交换顺序。

### 作业 0 的 Phong 着色器

对照[顶点程序](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_02.pdf#page=27)和[片元程序](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_02.pdf#page=28)，我主要关注颜色空间和几个向量的方向。

1. 片元先拿到插值后的 `vTextureCoord`，有贴图就按它查询颜色，否则使用统一的漫反射系数 `uKd`。框架用 2.2 次幂近似把贴图读数转到线性空间。
2. `uLightPos - vFragPos` 给出指向光源的向量。保留长度用来衰减，归一化后才和单位法线点乘。只把模型矩阵用在 `gl_Position` 上，表面虽然画到了新位置，计算高光的位置却可能还留在原处。
3. `reflect` 需要沿着光实际传播的方向入射，所以这里反转指向灯的向量，再把反射方向与视线方向做点积。这个版本用的是 Phong 高光。换成 Blinn–Phong 才会去算半程向量。
4. 环境、漫反射和高光先在线性空间相加，最后再用 $1/2.2$ 次幂近似显示编码。若把各项分别编码再加，结果往往偏亮。

这里有个容易照抄的细节。作业 0 示例的 `light_atten_coff` 把强度除以距离 $r$。若按辐射度量学模拟各向均匀的理想点光源，应该是 $I/r^2$。用一块始终正对灯的白板检验，距离加倍时，前者给出一半的漫反射亮度，后者只给四分之一。

[把中间量直接画出来](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_02.pdf#page=31)能很快发现是哪里出了问题。先用 $u,v$ 做红绿两个通道，沿着表面看颜色过渡。再只输出法线，检查物体旋转时法线有没有跟着转。最后把 $\max(0,\mathbf n\cdot\mathbf l)$ 画成灰度，若亮面始终背着灯，优先检查方向的正负和坐标系。

### 渲染方程与可见性

从方向 $\omega_o$ 观察表面点 $p$，看到的出射辐亮度由自发光 $L_e$ 和反射光 $L_r$ 组成。记 $\theta_i$ 为入射方向与表面法线的夹角。

$$
\begin{aligned}
L_o &= L_e + L_r,\\
L_r &= \int_{\Omega^+} L_i\,f_r\cos\theta_i\,\mathrm d\omega_i.
\end{aligned}
$$

积分遍历法线上方的半球 $\Omega^+$。$L_i(p,\omega_i)$ 是沿入射方向实际到达 $p$ 的辐亮度，$f_r(p,\omega_i,\omega_o)$ 描述材质把光从该方向反射到观察方向的能力。单独计算直接光照时，可以先查询**无遮挡时**的光源辐亮度 $L_{\rm light}$，把遮挡显式写成可见性 $V$。

$$
L_{\rm dir}=\int_{\Omega^+}
L_{\rm light}\,V\,f_r\cos\theta_i\,\mathrm d\omega_i.
$$

[课上有时把 BRDF 和余弦写在一起](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_02.pdf#page=35)，记作 $g(\omega_i,\omega_o)=f_r(\omega_i,\omega_o)\max(0,\mathbf n\cdot\omega_i)$，此时被积函数就是 $L_{\rm light}Vg$。可以用一张白纸检验有没有多乘一个余弦。平行光入射角变成 $60^\circ$ 时，理想漫反射亮度应该剩下正入射时的一半。如果只剩四分之一，很可能乘了两遍。

#### 立体角

把半球分成许多小块，每一块对积分的贡献约为被积函数在该处的值乘以立体角 $\Delta\omega$。按极角 $\theta$ 和方位角 $\phi$ 划分时，单位球面上的小块沿两个方向的边长分别约为 $\Delta\theta$ 和 $\sin\theta\,\Delta\phi$，因此

$$
\mathrm d\omega=\sin\theta\,\mathrm d\theta\,\mathrm d\phi.
$$

在经纬度环境贴图上，靠近极点和靠近赤道的两行像素一样多，可前者对应的纬线短得多。直接对像素求平均，会高估两极附近的光照。

例如一张经纬图从北极到南极分成 4 行，每行跨 $45^\circ$。最上一行占整球立体角的 $(1-\cos45^\circ)/2\approx14.6\%$，下一行却占 $\cos45^\circ/2\approx35.4\%$。像素个数相同，代表的方向范围相差一倍多。对常量环境图，把所有纹素的立体角加起来，应该回到 $4\pi$。

#### 阴影中的间接光

![只计算直接光照时，庭院的拱廊大部分处在黑暗中](/images/games202/02-pipeline/p37-direct.png)
*光源被墙和拱顶挡住，廊内许多点的直接光照为零。 [第 2 讲 · p.37](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_02.pdf#page=37)*

![同一庭院加入间接光后的结果](/images/games202/02-pipeline/p39-indirect.png)
*阳光先照到地面和墙壁，再反射进拱廊。阴影里的细节随间接光出现。 [第 2 讲 · p.39](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_02.pdf#page=39)*

这里我觉得最重要的是区分 $L_i$ 和 $L_{\rm light}$。阴影图比较失败，只能把对应光源的直接光贡献置零。沿同一方向，拱廊里的点可能正对着被太阳照亮的地面，$L_i$ 里还有地面的反射光。若把阴影系数乘到整个着色结果上，第二张图里拱廊的细节又会消失。

## 第 3 讲 · 实时阴影（一）Shadow Mapping、PCF 与 PCSS

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf)

### Shadow Mapping

从相机能看到地面上的一个点，从灯的位置却不一定能看到它。Shadow Mapping 把遮挡判断转成了另一台相机的深度测试。

![相机看见的地面点沿光线方向被前方物体遮挡](/images/games202/03-shadow-mapping/p10-visibility.png)
*从光源连向地面的线段先碰到遮挡物，从相机连向这个点的线段却一路畅通。 [第 3 讲 · p.10](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=10)*

**第一遍从光源看。** 用深度测试保留每个采样位置最近的表面，把深度存成 Shadow Map。记这张图在纹理坐标 $(u,v)$ 处的值为 $D(u,v)$。

**第二遍从相机看。** 把当前片元对应的三维点 $p$ 变换到光源的裁剪空间，做透视除法和坐标映射，得到 $(u,v,z_r)$。用与第一遍相同的深度约定，假设离光源越远深度越大，并给比较留出偏移量 $b$，则

$$
V(p)=
\begin{cases}
1,&z_r\le D(u,v)+b,\\
0,&z_r>D(u,v)+b.
\end{cases}
$$

这里的两个深度都来自光源。GAMES101 推导投影矩阵时把近平面映到 $+1$。这里按 OpenGL 常用的约定，近、远平面分别映到 $-1$ 和 $+1$，再把深度映到 $[0,1]$。如果换成近大远小的约定，比较方向也得反过来。

用一个片元走完第二遍。设它在光源裁剪空间的坐标是 $(1,-1,0.8,2)$。先除以 $w$ 得到 $(0.5,-0.5,0.4)$，再从 $[-1,1]$ 映射到 $[0,1]$，得到 $(u,v,z_r)=(0.75,0.25,0.7)$。若该处深度图里记录的是 0.3，先碰到的东西就挡住了它。若直接拿裁剪坐标里的 0.8 和深度图比较，相当于把两个不同坐标系里的数放到了一起。

#### 自遮挡（Shadow Acne）与深度偏移

Shadow Map 的一个纹素覆盖一小块表面，却只存了一个深度。假设光斜照在平面上，纹素中心稍靠近光源，边缘稍远。边缘的点查到中心的深度，就会误以为前面还有一层表面，地面上出现一条条暗纹。光线越贴近平面，同一纹素内的深度差越大。

![光源发出的采样线与相机看到的地面位置不同，橙色线段标出了深度偏移](/images/games202/03-shadow-mapping/p18-bias.png)
*比较时留出一点余量，可以容纳同一块表面上的深度差。 [第 3 讲 · p.18](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=18)*

偏移量 $b$ 太小会留下暗纹，太大会让真实的遮挡也通过测试，看起来影子离开了地面（Peter Panning）。

沿着阴影图的一行，假设相邻两个纹素中心的深度分别是 0.400 和 0.408。当地面在这里近似平坦、深度也近似线性变化时，偏离中心半个纹素，深度就能差 0.004。同一块地面正对灯时，相邻两个值却可能几乎相同。对两处都加 0.004，正对灯的位置就多让出了一段本可以分辨遮挡的距离。

[斜率相关的偏移](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=18)会随深度变化率增大。后面做 PCF 时需要注意，斜面上接收点自身的深度也在变化。拿中心一个 $z_r$ 去和整个窗口比较，离中心越远，误差可能越大。

[第二层深度](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=19)从另一侧处理这个问题。若一条光线穿过封闭的盒子，在 0.30 进入，在 0.36 离开，可以把比较面放在两者之间的 0.33。盒子正面的误差不容易越过这个阈值，盒子后面的地面仍被挡住。但一张单面的纸没有对应的出射面，第二个深度可能已经是远处的墙，取中点就失去了依据。

### 面光源与平均可见性

光源只露出一半，直接光照就只剩一半吗？

将长条灯按立体角均分成两块，两块对着色点的贡献分别为 9 和 1。无论挡住哪一块，可见比例都是 0.5。按比例算会得到 $0.5\times(9+1)=5$，实际留下的光可能是 1，也可能是 9。

![两个函数乘积的积分近似为第一个函数的平均值乘第二个函数的积分](/images/games202/03-shadow-mapping/p25-integral.png)
*如果其中一项在这块区域内近似常数，提到积分外造成的误差就很小。 [第 3 讲 · p.25](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=25)*

![将可见性从直接光照积分中分离，得到平均可见性与无遮挡光照的乘积](/images/games202/03-shadow-mapping/p26-visibility-integral.png)
*令第一项为可见性，第二项包含入射光、BRDF 和余弦项。 [第 3 讲 · p.26](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=26)*

设从着色点看，灯占据的方向范围为 $S$，立体角为 $|S|$。把无遮挡时每个方向的贡献记为 $G=L_{\rm light}f_r\cos\theta_i$，在 $S$ 上按立体角取平均记作 $\langle\cdot\rangle$。把[乘积积分的近似](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=25)展开，能直接看出误差来自哪一项。

$$
\begin{aligned}
\int_S VG\,\mathrm d\omega
={}&\langle V\rangle\int_S G\,\mathrm d\omega\\
&+ |S|\operatorname{Cov}(V,G)
\end{aligned}
$$

近似省掉了最后一项。$\operatorname{Cov}(V,G)=\langle VG\rangle-\langle V\rangle\langle G\rangle$。亮的一侧被挡住时，$G$ 大的地方 $V$ 小，协方差为负，按可见比例估出来就偏亮。均匀的小面光源照在漫反射表面上，$G$ 变化不大，此时近似比较合理。

还有一个细节。[原来的积分](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=27)可以写在整个半球上，因为光源之外 $L_{\rm light}=0$。把可见性单独提出来后，就得在光源对应的 $S$ 上求平均。房间里有一半方向没被挡住，并不能说明能看见半扇窗。

### PCF

Shadow Map 的阴影边界有锯齿，调深度偏移也补不回缺失的采样。直觉上可以先把深度图模糊一遍。假设相邻两个纹素的线性深度是 4 和 8，接收点深度是 7，忽略偏移。

- 先平均深度，得到 6。$7>6$，结果是全暗。
- 先比较，7 比 4 远，比 8 近。一次被挡，一次通过，平均可见性是 0.5。

Percentage Closer Filtering（PCF）取第二种顺序。每次固定接收点，只改变在阴影图中查询的位置。

$$
\begin{aligned}
v_q &=\mathbf 1[z_r\le D(q)+b],\\
V_{\rm PCF}(p)&=\sum_{q\in N(u,v)}w_q v_q .
\end{aligned}
$$

其中 $\mathbf 1$ 表示比较通过时取 1，否则取 0。权重 $w_q$ 之和为 1。课上的 $3\times3$ 窗口里，9 次比较有 6 次通过，等权平均后可见性为 $6/9$。

[课件里还对比了直接模糊屏幕上的硬阴影](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_04.pdf#page=12)。若屏幕上相邻两点分别在杯壁和桌面，光源视角下的深度是 4 和 7，对应的阴影图深度仍是 4 和 8，两次都通过，模糊后得到 1。PCF 固定的是接收点，在屏幕上取邻居时，连比较用的接收点都变了。

![同一螺旋物体投在地面上的阴影，左侧边缘有阶梯，右侧更平滑](/images/games202/03-shadow-mapping/p33-pcf.png)
*固定大小的 PCF 能缓和锯齿，影子的不同部分却都用了相同的滤波范围。 [第 3 讲 · p.33](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=33)*

用硬件做 PCF 时，要看采样器插值的是哪个量。普通深度纹理先插值四个深度，比较采样器可以先逐个比较再插值。后者才能得到介于 0 和 1 之间的可见性。

### PCSS

笔尖接触纸面时，影子几乎和笔尖一样清楚。沿着笔杆往上看，影子却越来越模糊。[固定大小的 PCF 窗口](https://archibaldyw.github.io/2024/04/15/Games202-01-Real-time_Shadows/)做不出这种变化。PCF 统计的是相邻纹素通过深度比较的比例，实际想估计的是接收点能看到多少光源。要模拟这个变化，得先知道哪里该用多大的窗口。

![面光源两端的光线掠过遮挡物边缘，在接收面上围出半影](/images/games202/03-shadow-mapping/p37-penumbra.png)
*遮挡物上下两组三角形相似。光源宽度对应半影宽度，光源到遮挡物的距离对应遮挡物到接收面的距离。 [第 3 讲 · p.37](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=37)*

在光源、遮挡物和接收面相互平行的截面里，光源两端发出的光线恰好擦过同一条遮挡边。边的两侧各形成一个三角形。设光源宽度为 $w_L$，光源到遮挡物和接收面的距离分别为 $d_b$、$d_r$。由相似三角形得到

$$
w_{\rm penumbra}=w_L\,\frac{d_r-d_b}{d_b}.
$$

遮挡物贴近接收面时，$d_b\approx d_r$，半影宽度趋近于零。保持接收面不动，把遮挡物移向光源，分子增大、分母减小，影子就更软。

取灯宽 $w_L=2$ cm，桌面离灯 $d_r=80$ cm。遮挡边离灯 72 cm 时，半影约宽 $2\times8/72\approx0.22$ cm。把它抬到离灯 40 cm，半影就有 2 cm 宽。这个宽度现在还是桌面上的长度，不能直接当作 Shadow Map 的纹素数。

取阴影图的水平分辨率为 1024，假设在桌面深度处横跨 128 cm。桌面上 2 cm 的半影占 $2\times1024/128=16$ 个纹素。着色器里常用的是**半径**，这里只有 8 个纹素。

[Percentage Closer Soft Shadows](https://developer.download.nvidia.com/shaderlibrary/docs/shadow_PCSS.pdf)（PCSS）分三步计算。

1. 在 Shadow Map 上搜索可能遮挡接收点的区域，取出深度小于接收点的样本，求它们的平均深度，估计 $d_b$。没有遮挡物时直接返回全亮。
2. 由 $d_b$ 和 $d_r$ 估计半影宽度，再按光源投影换算成纹理中的滤波范围。
3. 在这个范围内执行 PCF，得到软阴影。

#### 搜索半径与滤波半径

![从接收点连向矩形光源四个角，连线在光源投影平面上截出红色的搜索范围](/images/games202/03-shadow-mapping/p39-search.png)
*红色区域由接收点和光源边界决定。画出这块范围时，还没有用到蓝色遮挡物的深度。 [第 3 讲 · p.39](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=39)*

假设光源半宽为 $R_L$，阴影相机的近平面离光源中心 $n$，接收点的线性深度是 $d_r$。从接收点往光源看，截面从接收点处的 0 逐渐增大，到光源处达到 $R_L$。在近平面上截出的搜索半宽就是

$$
R_{\rm search}=R_L\,\frac{d_r-n}{d_r}
$$

找到遮挡物以后，先按半影公式求出桌面上的半宽，再用透视投影比例 $n/d_r$ 把它缩回同一张近平面。

$$
R_{\rm filter}=R_L\,
\frac{d_r-d_b}{d_b}\frac{n}{d_r}
$$

仍取 $R_L=1$ cm，$d_r=80$ cm，令 $n=20$ cm。近平面宽度为 $128\times20/80=32$ cm，1 cm 对应 32 个纹素。

- 搜索半径为 $0.75$ cm，即 24 个纹素。计算时根本不需要知道遮挡物在哪。
- 搜到的平均遮挡深度若为 40 cm，滤波半径为 $0.25$ cm，即 8 个纹素，正好和直接在桌面上换算的结果一致。

把笔杆放到桌面上，搜索半径仍是 24，滤波半径却趋近于零。若窗口中有两根一高一低的笔杆，只用一个平均深度就很难保留各自的半影宽度。

这里用的是[透视阴影图上的平行平面近似](https://developer.download.nvidia.com/whitepapers/2008/PCSS_Integration.pdf)。换成正交投影的方向光，世界长度到纹素长度的缩放不再随深度变化，不能直接套用最后的 $n/d_r$。

#### 深度比较与线性距离

沿用 $n=20$ cm 的例子，选远平面 $f=100$ cm。设光源相机采用常见的有限远透视投影，近平面存 0，远平面存 1。纹理深度 $z$ 是 $1/d$ 的一次函数。把 $d=n$ 和 $d=f$ 代进去定出两个系数，便能来回换算。

$$
\begin{aligned}
z(d)&=\frac{f}{f-n}\left(1-\frac nd\right)\\
d(z)&=\frac{nf}{f-z(f-n)}
\end{aligned}
$$

在 40 cm 的遮挡物写入 0.625，在 80 cm 的桌面写入 0.9375。大小顺序保留了，硬阴影比较仍然正确。若直接拿这两个数算 $(z_r-z_b)/z_b$，得到 0.5。还原成距离再算 $(80-40)/40$，答案却是 1。笔杆的位置没有变，算出来的半影竟然窄了一半。由于这个换算是非线性的，估计平均遮挡距离时也要先还原各个样本的距离，再取平均。

## 第 4 讲 · 实时阴影（二）VSSM、矩阴影图与距离场

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_04.pdf)

### 从 PCF 到方差阴影图（VSM）

[PCSS](#pcss) 有两处开销会随窗口增大。第一步要计算遮挡物的平均深度，第三步要做 PCF。窗口从 $5\times5$ 扩到 $25\times25$，逐点读取就从 25 次增加到 625 次。VSM 先解决后一个问题。

仍取上一讲的两个深度 4 和 8，接收点深度 $t=7$。如果等概率地随机选一个纹素，选到深度大于等于 7 的概率正好是 0.5。这个概率就是 PCF 的结果。更一般地，把归一化的滤波权重 $w_i$ 看作采样第 $i$ 个纹素的概率，深度记为 $Z$。

$$
V(t)=\sum_i w_i\,\mathbf 1[z_i\ge t]=P(Z\ge t).
$$

如果存下整个窗口的深度直方图，查询 $t$ 右边（含 $t$）的概率就行了。问题是能不能只存几个数，就把这个概率估计出来？

![两种几何表面投影到深度图后形成的单峰和多峰分布](/images/games202/04-shadow-filtering/p31-distribution.png)
*同一个窗口可能只覆盖一个连续表面，也可能同时覆盖近处的遮挡物和远处的地面。 [第 4 讲 · p.31](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_04.pdf#page=31)*

Variance Shadow Mapping（VSM）只存两个数来描述分布。绘制时写出 $z$ 和 $z^2$，分别在窗口内求平均，得到

$$
\mu=E[Z],\qquad \sigma^2=E[Z^2]-\mu^2.
$$

当 $t>\mu$ 时，单侧切比雪夫不等式给出

$$
P(Z\ge t)\le
\frac{\sigma^2}{\sigma^2+(t-\mu)^2}.
$$

VSM 用这个上界估计可见性，$t\le\mu$ 时取 1。这个不等式对任何方差有限的深度分布都成立。误差来自**把上界当成实际比例**。

#### 单侧切比雪夫不等式的推导

[课件用考试成绩的直方图](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_04.pdf#page=15)举例。若分布是高斯，只要知道均值和方差就能算出尾部概率。阴影图里的一块窗口可能同时覆盖杯沿和桌面，出现两个峰。[单侧切比雪夫不等式](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_04.pdf#page=18)在这里有用，恰恰因为它不要求正态分布。

记 $Y=Z-\mu$，$d=t-\mu>0$。只要 $Y\ge d$，对任意 $a\ge0$ 就有 $(Y+a)^2\ge(d+a)^2$。把所有样本的平方项加起来，其中仅仅通过比较的那部分，就给出了下面这个下限。

$$
\begin{aligned}
\sigma^2+a^2 &= E[(Y+a)^2]\\
&\ge P(Y\ge d)(d+a)^2.
\end{aligned}
$$

第一行用到了 $E[Y]=0$。把 $(d+a)^2$ 除到左边，得到一组关于 $a$ 的上界。对 $\frac{\sigma^2+a^2}{(d+a)^2}$ 求导，分子的符号由 $ad-\sigma^2$ 决定，所以取 $a=\sigma^2/d$ 时界最紧，代回去就是上面的式子。$d\le 0$ 时，这个推导不能照搬。

#### 两个矩相同的窗口

把上一讲的两个深度各重复 5 次，再构造另一组均值和方差相同的样本。这次把接收点放在 $t=8$。

| 窗口内的深度 | PCF 通过数 | VSM 估计的可见性 |
| --- | --- | --- |
| 5 个 4，5 个 8 | 5 个 | 50% |
| 2 个 2，8 个 7 | 0 个 | 50% |

两组的均值都是 6，平方均值都是 40，方差都是 4。代入上界只能得到 $4/(4+2^2)=0.5$。第二组明明没有一个样本能通过比较，结果却亮了一半。这就是漏光。即使用积分图把两个均值算得完全准确，漏光依然存在。

若窗口内所有深度都等于 4，方差为零，$t=8$ 时上界恰好也是零。漏光通常在一个窗口覆盖多层表面时更明显。

### VSSM 与平均遮挡深度

还剩 PCSS 第一步。Variance Soft Shadow Mapping（VSSM）先在搜索窗口中用 VSM 估计可见比例 $v$。窗口里的纹素可以按深度测试分成两组，通过的记为 lit，未通过的记为 block。整个窗口的均值满足

$$
\mu=(1-v)\,\bar z_{\rm block}+v\,\bar z_{\rm lit}.
$$

如果接收面近似平坦，未遮挡部分的平均深度可以用 $t$ 近似，于是

$$
\bar z_{\rm block}\approx\frac{\mu-vt}{1-v}.
$$

代入上面第一组数据，得到 $(6-0.5\times8)/0.5=4$，正好是遮挡物深度。第二组也会算出 4，可它的全部样本都是遮挡物，平均深度应当是 6。这个误差还会传到半影宽度里。

取光源宽度为 1，估计出的半影宽度为 $(8-4)/4=1$，用真实平均深度则是 $(8-6)/6=1/3$。还没走到最后的 PCF，窗口就已经放大了三倍。

当 $v=1$ 时，分母为零，简化算法按全亮处理。其余情况先估计半影宽度，再到**新的滤波窗口**里重新查询均值和方差。接收面起伏大时，$\bar z_{\rm lit}\approx t$ 也容易失效。[VSSM 论文](https://jankautz.com/publications/VSSM_PG2010.pdf)把这类窗口细分，让每个小区域里的接收面更接近平面。

把式子改写成 $\bar z_{\rm block}\approx t-(t-\mu)/(1-v)$，可以看清什么时候误差最严重。取 $t=8,\ \mu=7.8$，$v$ 从 0.95 改到 0.96，$\bar z_{\rm block}$ 就从 4 变到 3。遮挡比例只有几个百分点时，均值很难反推准确。

### Mipmap 与积分图

$E[Z^2]$ 和 $E[Z]^2$ 的计算顺序不能换。深度和深度平方要分别存进两个通道，再对两者分别做区域平均。

Mipmap 每一层都预先合并了相邻纹素。根据窗口尺寸选层并插值，能快速得到近似均值。窗口的位置和形状未必与纹理层级对齐，因此结果会有偏差。

积分图（Summed-Area Table，SAT）在每个位置存下从左上角到这里的矩形总和。对 $z$ 和 $z^2$ 分别建表，就能用四个角的值求出任意轴对齐整数矩形内的两个和，再除以纹素数得到均值。

![用四个前缀矩形的和相减再相加，得到蓝色查询区域的和](/images/games202/04-shadow-filtering/p28-sat.png)
*先减去上方和左方多余的矩形。左上角被减了两次，最后要加回来一次。 [第 4 讲 · p.28](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_04.pdf#page=28)*

把积分图写成 $S(x,y)$，只累加列号小于 $x$、行号小于 $y$ 的纹素。矩形 $[x_0,x_1)\times[y_0,y_1)$ 的总和是

$$
\begin{aligned}
& S(x_1,y_1)-S(x_0,y_1)\\
&\quad -S(x_1,y_0)+S(x_0,y_0).
\end{aligned}
$$

#### 并行前缀和与精度

假设一行有 8 个深度值。每个线程只读自己和左边一格，第一轮就能得到末尾两个数的和。第二轮读取前一轮的结果，向左跨两格合并，覆盖四个数。第三轮跨四格，得到这一行的前缀和。越出左边界的部分按零处理。沿列再做一次同样的扫描，就得到了 [二维 SAT](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_04.pdf#page=28)。

用这种并行倍增法建一张 $1024\times1024$ 的表，行列方向各要 10 轮。每一轮能让大量纹素同时计算，但轮与轮之间有依赖。阴影图一更新，这笔开销就得重新付。若只查很小的方形窗口，直接采样或用硬件 Mipmap 可能更划算。细长的矩形窗口和变化很大的滤波范围，才更能体现 SAT 的优势。

还要留意精度。深度集中在 100 附近时，$E[Z^2]$ 和 $\mu^2$ 都在一万附近，两者的差却可能只有万分之一。低精度存储会把差值抹掉，甚至算出负方差。给方差设一个小的非负下限可以避免数值异常，但设得越大，同一平面也越容易被当成一片分散的深度。

### 四阶矩阴影图（MSM）

继续看刚才的两个窗口。第一组的三次方均值是 288，第二组是 276。只要再多存一项，它们就能被区分开。[Moment Shadow Mapping](https://momentsingraphics.de/Media/I3D2015/MomentShadowMapping.pdf)（MSM）保存 $z,z^2,z^3,z^4$，用前四阶矩约束可能的深度分布，给可见性求一个更紧的界。代价是纹理存储和重建计算量都会增加。

第 $k$ 阶原点矩就是 $\mathbb E[Z^k]$。多存几个矩可以排除更多不可能的分布，一般仍不足以唯一确定所有纹素的深度。

[课件里的台阶](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_04.pdf#page=36)是累积分布函数（CDF），横坐标是深度 $t$，纵坐标 $F(t)=P(Z\le t)$ 表示深度没超过它的样本占多少。沿着第一组数据从近往远扫，到了 4，曲线跳到 0.5，到了 8 又跳到 1。

拿这条曲线反查 PCF。按前面「深度相等也能通过」的约定，接收点在 8 时，挡住它的是**严格小于 8** 的五个 4。该读的是跳到 1 之前的高度 $F(8^-)=0.5$，可见性就是 $1-F(8^-)=0.5$。如果直接算 $1-F(8)$ 就成了 0，恰好漏掉了五个与接收点等深的样本。

![拱廊中方差阴影图与四阶矩阴影图的漏光对比](/images/games202/04-shadow-filtering/p38-moments.png)
*观察左图箭头所指的拱顶和墙角。加入高阶矩后，右图保留了这些区域的遮挡。 [第 4 讲 · p.38](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_04.pdf#page=38)*

#### 从矩还原两层深度

先把前面那张表的具体深度遮住，只留下第一组的三个数。记 $m_k=\mathbb E[Z^k]$，已知 $m_1=6,m_2=40,m_3=288$。设两层的深度是 $a,b$。无论抽到了哪一层，下面的多项式都等于零。

$$
\begin{aligned}
q(Z)&=(Z-a)(Z-b)\\
&=Z^2-sZ+p
\end{aligned}
$$

其中 $s=a+b,\ p=ab$。分别对 $q(Z)$ 和 $Zq(Z)$ 求期望，就能用已知的矩列出两个方程。

$$
\begin{aligned}
40-6s+p&=0\\
288-40s+6p&=0
\end{aligned}
$$

解得 $s=12,p=32$，于是 $q$ 的两个根是 4 和 8。均值恰好在中间，所以各占一半。把第二行的 288 换成另一组的 276，就会解出 2 和 7，均值为 6 时各占 20% 和 80%。

既然三项就够了，第四项能告诉我们什么？刚才预先假定了**只有两层**。有了 $m_4$，还可以展开 $q(Z)^2$，算出它的期望。平方项始终非负，只有全部概率都落在这两个根上，期望才会是零。这个小例子解释了多存一阶矩能排除什么样的分布。一般场景不预设只有两层，实际算法仍要在符合矩约束的分布中求界。

### 距离场与球面追踪

前面一直在研究怎样从一张深度图估计遮挡。[距离场软阴影](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_05.pdf#page=5)直接在三维空间沿光线前进。即使没有相交，也能量出光线离遮挡物的边缘有多近。

有符号距离场（SDF）在空间中的每一点记录到最近表面的距离。约定物体外部为正，内部为负，表面满足 $d(p)=0$。

同一个球面有许多隐式写法。半径为 1 的球，$\|p\|-1$ 和 $\|p\|^2-1$ 都能用零值找出表面。在离球心 2 个单位的地方，前一个函数给出 1，后一个给出 3。沿指向球心的射线一步走 3，会直接走到球的另一侧。球面追踪用到了**函数值本身有长度的含义**，只知道内外的符号还不够。

从物体外一点 $p$ 出发，以 $d(p)$ 为半径画球。因为最近的表面也在这么远的地方，球内没有任何表面。沿单位方向 $\omega$ 前进 $d(p)$，就不会越过第一个交点。这给出了 Sphere Tracing 的步长。

$$
p_{k+1}=p_k+d(p_k)\,\omega.
$$

离表面远时可以大步前进，靠近表面时步长自动缩小。距离小到一定程度就认为命中，走到光源仍未命中则中心光线可见。发射阴影射线时要先从表面稍微移开，否则起点的距离为零，第一步就会命中自己。只要步长**不超过到最近表面的距离**，这一步就是安全的。步长偏小，通常只是多走几步。若把距离场存在粗网格中，插值结果高估了距离，就有可能一步跨过薄墙。

#### 从空球估计半影

![一条射线上三个采样点各自的空球，以及从起点引出的切线](/images/games202/04-shadow-filtering/p12-safe-angle.png)
*空球半径相同，离起点越远，张开的角度越小。沿光线各处最窄的角度限制了有多少光能通过。 [第 5 讲 · p.12](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_05.pdf#page=12)*

从着色点 $o$ 沿单位方向 $\omega$ 向光源行进，光源距离为 $t_L$。在 $p$ 处，连接 $o$ 和空球切点，半径与切线垂直，所以球的角半径满足

$$
\sin\theta=\frac{d(p)}{\|p-o\|}.
$$

中心光线即使没有撞到物体，也可能从遮挡物的边缘擦过。此时某一步的 $d(p)$ 很小，允许光线通过的角度很窄，接收点就可能在半影里。常用近似是在离开起点之后取各步最小的距离比，再乘系数 $k$，限制到 $[0,1]$。

$$
\begin{aligned}
s&=\min_{0<t<t_L}\frac{d(o+t\omega)}{t},\\
V&\approx\min(1,ks).
\end{aligned}
$$

命中遮挡物时直接令 $V=0$。$k$ 越大，越容易达到全亮，半影也越窄。这个比例估计的是光线周围还有多少空隙，实际光源的可见面积还会受形状影响。

例如两处离最近表面都只有 0.1 m，第一处离起点 1 m，第二处离起点 5 m。它们给出的比值分别是 0.1 和 0.02。取 $k=10$，两处给出的可见性候选值分别是 1 和 0.2。远处那道缝看上去更窄，所以对这条光线的限制更强。

![同一拱形物体的距离场软阴影与硬阴影](/images/games202/04-shadow-filtering/p06-sdf-shadow.png)
*左图靠近墙脚的影子较实，离墙越远边缘越模糊。右图只沿一个方向判断相交。 [第 5 讲 · p.6](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_05.pdf#page=6)*

#### 距离场的存储与更新

挪动一盏灯，要重新渲染它的阴影图。物体的距离场却可以保留，只需从着色点朝新的灯位追踪。即使物体做刚体运动，查询时把点变换回局部坐标系也能继续用原来的距离场。

[距离场的存储代价](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_05.pdf#page=15)来自第三个维度。一张 $256^3$ 的稠密网格，单通道每格 2 字节就要 32 MiB。三个方向的间距都减半，容量会涨到 256 MiB。细杯沿需要足够小的网格间距，变形物体还会改变距离值本身。预计算省下的求交工作，有一部分就花在表示和更新几何上。

[字体边缘的抗锯齿](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_05.pdf#page=16)也能用距离场。二维纹理存下到笔画轮廓的带符号距离，放大时先插值距离，再用零等值线确定轮廓。根据一个屏幕像素跨过的距离范围做平滑过渡，笔画内外的过渡带就能随缩放调整。这里用到的是轮廓附近的距离变化，不需要沿射线行进。

## 第 5 讲 · 实时环境光照（一）预滤波与 Split Sum

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_05.pdf)

### 基于图像的光照（IBL）

[Image-Based Lighting（IBL）](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_05.pdf#page=20) 把环境贴图的像素值当作从各方向照进来的辐亮度。这里默认光源足够远，场景中不同点朝同一个方向查到的环境光都一样。局部遮挡另算。

普通全景照片里，正对着太阳和一面白墙的两个像素可能都已经曝光到纯白。拿它照亮物体，相当于假设这两个方向一样亮。因此环境贴图要尽量保留高动态范围，并在线性空间里做积分。

与第 2 讲的[立体角](#立体角)对应，经纬图中一格的权重为

$$
\Delta\omega\approx\sin\theta\,\Delta\theta\,\Delta\phi.
$$

$\theta$ 从北极量起。$\theta=30^\circ$ 处一个纹素的权重只有赤道处的一半。换成立方体贴图虽然减轻了极点的拉伸，面中心和角落的纹素也仍有不同的立体角。

### 环境贴图与预滤波

对 Lambert 漫反射，反照率 $\rho$ 与方向无关。暂时忽略遮挡，积分中剩下的量只和表面朝向有关，可以提前算成一张辐照度图。

$$
\begin{aligned}
E(\mathbf n)&=\int_{\Omega^+}L_i(\omega)
(\mathbf n\cdot\omega)\,\mathrm d\omega,\\
L_{\rm diff}&=\frac{\rho}{\pi}E(\mathbf n).
\end{aligned}
$$

运行时用法线 $\mathbf n$ 查这张图，再乘 $\rho/\pi$。有的实现已经在贴图里除过 $\pi$，用单位白色环境可以查出来。读到 $\pi$ 的是 $E$，读到 1 的是 $E/\pi$。

对镜面反射，绕着同一个点换个角度看，结果也会变。光滑表面只反射镜面方向附近的光，粗糙表面则混合了周围更大范围的环境光。可以预先按不同粗糙度过滤环境贴图。

![同一张森林环境贴图按逐渐增大的范围预滤波](/images/games202/05-environment-lighting/p25-prefilter.png)
*粗糙度增大时，树枝等高频细节逐渐消失，天空和地面的大块明暗仍然保留。 [第 5 讲 · p.25](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_05.pdf#page=25)*

运行时根据视线 $\mathbf v$ 和法线 $\mathbf n$ 得到镜面反射方向 $\mathbf r=2(\mathbf n\cdot\mathbf v)\mathbf n-\mathbf v$，再按粗糙度选择对应层级。两层之间可以插值。

这里和普通 Mipmap 很像，都是一层比一层模糊。区别在于普通纹理缩小时，一个像素覆盖的纹理范围变大，要根据这个范围选层。上图即使相机完全没动，只要把球磨粗，反射就来自更宽的方向范围，选的层也要跟着变。

### Split Sum 近似

[课件第 23 页](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_05.pdf#page=23)把求平均的积分域写成 $\Omega_G$。我觉得这一页要和第 3 讲的面光源放在一起看。之前求平均可见性时，范围限在光源上。这里求平均入射光，要看材质对哪些方向有响应。假如镜子只反射太阳所在的那一小块方向，拿整个半球的平均亮度去代替它就完全错了。

先算两个等立体角的方向。入射亮度为 10 和 2，材质和余弦给出的权重为 0.3 和 0.1，直接求和是 $10\times0.3+2\times0.1=3.2$。也可以写成加权平均亮度 8 乘上权重之和 0.4。到这里为止都没有近似。

把两个方向换成半球，记镜面反射分量的权重为 $W=f_r\cos\theta_i$，在权重积分为正时定义

$$
\bar L_W=
\frac{\int_{\Omega^+} L_i W\,\mathrm d\omega_i}
     {\int_{\Omega^+} W\,\mathrm d\omega_i}.
$$

真正的近似发生在第一项。$\bar L_W$ 随法线、视角和材质一起变化，很难全部存下来。Split Sum 用前面按反射方向和粗糙度查询的环境贴图代替它。

$$
\begin{aligned}
L_{\rm spec}
&=\bar L_W\int_{\Omega^+}W(\omega_i)\,\mathrm d\omega_i\\
&\approx\bar L(\mathbf r,\alpha)
\int_{\Omega^+}W(\omega_i)\,\mathrm d\omega_i.
\end{aligned}
$$

[UE4 的预滤波](https://cdn2.unrealengine.com/Resources/files/2013SiggraphPresentationsNotes-26915738.pdf)在生成每一层时令 $\mathbf n=\mathbf v=\mathbf r$，这样只需要一个以 $\mathbf r$ 为中心、随粗糙度 $\alpha$ 变宽的对称分布。代价在掠射角下最明显。贴近地面看灯光的倒影，高光会沿一个方向拉长，用这个对称分布就很难保留它的形状。

回到刚才的两个方向。若把二者看得同样重要，平均亮度就从 8 降到了 6，结果只有 $6\times0.4=2.4$。对调两束光的亮度，真实值变成 $2\times0.3+10\times0.1=1.6$，近似值还是 2.4。前一次算暗了，这一次又算亮了。

[预滤波的实际做法](https://learnopengl.com/PBR/IBL/Specular-IBL)会按粗糙度采样微表面法线，求出各自的反射方向，跳过落在表面下方的方向，再把环境颜色按入射余弦累加，除以累积权重。最后这一步让纯色贴图模糊多少次都还是原来的颜色。积分所需的大量采样移到了生成贴图的阶段。

### BRDF 积分查找表

第二项 $\int W\,\mathrm d\omega_i$ 是材质对单位白色环境的响应。粗糙度和观察角固定后，金属换个颜色还得重新积分吗？看一下微表面模型里[Schlick 近似的展开](https://www.cnblogs.com/GeraltofChina/p/15542447.html)，把正入射反射率 $F_0$ 单独写出来。

$$
\begin{aligned}
F_c&=(1-\mathbf v\cdot\mathbf h)^5,\\
F&=F_0(1-F_c)+F_c,
\end{aligned}
$$

其中 $\mathbf h$ 为入射与出射方向的半程向量，$F_0$ 为正入射反射率。把其余因子记作 $K$，即 $W=KF$。展开积分后，$F_0$ 可以提到积分号外面。

具体看[微表面 BRDF 的分母](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_05.pdf#page=28)。记 $\omega_i$ 为从着色点指向光源的方向，$\mathbf n\cdot\mathbf v>0$。BRDF 乘上入射余弦后，分母里的同一个余弦正好约掉，剩下

$$
K=\frac{D(\mathbf h)\,G(\omega_i,\mathbf v)}
{4(\mathbf n\cdot\mathbf v)}.
$$

$D$ 是微表面法线的分布，$G$ 描述微表面间的遮蔽。两者都与 $F_0$ 无关。于是把 $K$ 与 $F_c$ 的组合积起来，只留下两个和材质颜色无关的量。

$$
\begin{aligned}
A &= \int_{\Omega^+}K(1-F_c)\,\mathrm d\omega_i,\\
B &= \int_{\Omega^+}KF_c\,\mathrm d\omega_i,\\
\int_{\Omega^+} W\,\mathrm d\omega_i &=F_0A+B.
\end{aligned}
$$

对固定的各向同性微表面模型，$A$ 和 $B$ 只依赖粗糙度和 $\mathbf n\cdot\mathbf v$，可以存进一张双通道查找表。运行时查一次环境贴图、一次表，得到 $\bar L(F_0A+B)$。若整片环境都是同一种颜色，所有归一化的加权平均都相同，这时第一项的近似就没有误差。

#### 查找表的预计算

看[第 31 页的红绿色小图](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_05.pdf#page=31)。固定一行就固定了粗糙度，固定一列就固定了 $\mathbf n\cdot\mathbf v$。把法线朝上，视线放在 $xz$ 平面里，对许多个入射方向分别计算上面的两个被积函数。若在半球上均匀采样，每一项的样本均值乘 $2\pi$ 就是对应积分的估计值。若按材质的重要性采样，每一项则要先除以对应的方向概率密度，再求平均。

一开始看采样代码时容易疑惑，公式里有法线分布 $D$，怎么到了累加时就没了？

对照[UE4 的采样公式](https://cdn2.unrealengine.com/Resources/files/2013SiggraphPresentationsNotes-26915738.pdf#page=5)。固定视线 $\mathbf v$，先按投影面积抽微表面法线 $\mathbf h$，再把视线绕 $\mathbf h$ 反射得到入射方向 $\omega_i$。两个方向对应的立体角不同，要先[换算概率密度](#半程向量与立体角的变换)。

$$
\begin{aligned}
p_h(\mathbf h)&=D(\mathbf h)(\mathbf n\cdot\mathbf h)\\
p_i(\omega_i)&=\frac{p_h(\mathbf h)}{4|\mathbf v\cdot\mathbf h|}
\end{aligned}
$$

对落在表面上方的有效样本，用前面的 $K$ 除以这个密度，分子和分母里的 $D$ 恰好抵消。

$$
\frac{K}{p_i}=
\frac{G\,|\mathbf v\cdot\mathbf h|}
{(\mathbf n\cdot\mathbf v)(\mathbf n\cdot\mathbf h)}
$$

用这个权重分别乘 $1-F_c$ 和 $F_c$，就得到一次采样对 $A,B$ 的贡献。反射到表面下方的样本贡献为 0，最后仍除以**总抽样次数**。若只除以有效次数，就把那些本该为 0 的样本排除在平均之外了。粗糙度仍在起作用，它改变了哪些法线会被抽到，也会改变 $G$。

#### 查表与材质颜色

这里能任意选视线所在的平面，依赖的是各向同性和单位白色环境。换成有明确拉丝方向的金属，顺着纹路和横着纹路看，即使倾角相同，高光也会不同。此时二维查找表少了一个方向参数。

例如只算红色通道。预滤波得到 $\bar L=8$，查表拿到 $A=0.7,B=0.02$。若 $F_0=0.04$，结果是 $8(0.04\times0.7+0.02)=0.384$。换成 $F_0=0.5$，结果变成 2.96。只要粗糙度和观察角不变，第二张表仍然读同一个位置。

| 运行时要读什么 | 用什么查 | 什么变化需要重算这张表 |
| --- | --- | --- |
| 预滤波环境的 RGB | 反射方向、粗糙度 | 环境内容变化，或改变预滤波的权重 |
| BRDF 积分的 $A,B$ | $\mathbf n\cdot\mathbf v$、粗糙度 | 换用不同的 BRDF 或参数化方式 |

![两排不同粗糙度的金属球对比数值积分与 Split Sum](/images/games202/05-environment-lighting/p32-split-sum.png)
*上排为参考结果，下排为 Split Sum。由左至右，粗糙度增加，高光逐渐铺开。 [第 5 讲 · p.32](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_05.pdf#page=32)*

## 第 6 讲 · 实时环境光照（二）球谐函数与预计算辐射传输

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_06.pdf)

### 环境光照下的遮挡

把两个相同的白球分别放在屋檐下和空地上。朝上的两个点法线一样，材质一样，查[上一讲的辐照度图](#环境贴图与预滤波)就会得到一样的结果。少算的恰好是从这两个位置能看到哪些方向的天空。

[课件给了两种看法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_06.pdf#page=5)。把环境离散成许多小灯，灯的数量翻倍，绘制阴影图的次数也会翻倍。换个角度看，每次随机选几个方向测试可见性，若杯子与墙之间只有一道细缝能透光，连续许多次采样都可能错过那道缝。

给每个点存一个可见比例也不太够。假如两处各能看到一半天空，一处只看得见东边，另一处只看得见西边，日出时它们的亮度应该相差很大。

### 从傅里叶级数到球谐函数

[傅里叶级数](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_06.pdf#page=9)把一圈方向上的函数写成常数和不同频率的正弦、余弦之和。假设灯光沿水平方向分布为

$$
L(\phi)=2+\cos\phi+0.5\cos(8\phi).
$$

让接收器对所有方向同样敏感，绕一圈求平均，两项余弦的正负部分都抵消，只剩 2。再让它对前方更敏感，权重改为 $1+\cos\phi$。两者相乘后取平均，除了原来的 2，多出一项 $\cos^2\phi$ 的平均值 $1/2$。八次起伏的那一项还是没有贡献。

这个例子里，照明有高频，接收器却只有常量和一阶余弦两项。在[乘积积分](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_06.pdf#page=13)中，不同频率的项互相正交。即便不记录照明的八阶项，积分结果也完全相同。

把圆周换成单位球面，对应的一组正交基就是球谐函数（Spherical Harmonics，SH）。取实球谐基 $Y_{\ell m}$，第 $\ell$ 阶有 $2\ell+1$ 个基函数。保留到第 $n$ 阶，共有 $(n+1)^2$ 个系数。

![从零阶到三阶的球谐基函数，依次有一、三、五、七个](/images/games202/06-radiance-transfer/p17-sh-basis.png)
*零阶在所有方向上相同。阶数增加时，基函数能区分球面上更细的方向变化，蓝色和黄色表示正负两种符号。 [第 6 讲 · p.17](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_06.pdf#page=17)*

把双下标简记为 $j$，用 $B_j$ 表示第 $j$ 个基函数。一个系数是环境光 $L$ 和对应基函数的内积。重建时，用这些系数对基函数加权求和。

$$
\begin{aligned}
l_j&=\int_{\mathbb S^2} L(\omega)B_j(\omega)\,\mathrm d\omega,\\
L(\omega)&\approx\sum_j l_j B_j(\omega).
\end{aligned}
$$

正交归一意味着 $\int B_jB_k\,\mathrm d\omega$ 在 $j=k$ 时等于 1，其余为 0。因此求某一项的系数时，其他基函数的贡献恰好抵消。

#### 前三阶实球谐基

用 $(x,y,z)$ 表示单位方向，暂时省掉归一化系数和符号约定。

| 阶数 | 基函数的形状 | 能分清什么 |
| --- | --- | --- |
| 0 | $1$ | 整体亮度 |
| 1 | $x,y,z$ | 两个相反方向哪边更亮 |
| 2 | $xy,yz,3z^2-1,xz,x^2-y^2$ | 两极与赤道、不同象限间的差异 |

沿 $z$ 方向的那一项在北半球为正、南半球为负。图上的颜色用来区分正负，离球心的距离常用来画绝对值。对上下对称的环境，两半球对这一项贡献相消，但两极都很亮、赤道很暗的情况，仍然可以被 $3z^2-1$ 区分出来。

保留到二阶有 9 个基函数，也常叫保留三个频带。彩色环境的每个系数有 RGB 三个分量，所以一共要存 27 个标量。

#### 从环境贴图求球谐系数

取正交归一的零阶基 $B_0=1/\sqrt{4\pi}$，让所有方向的亮度都是 $C$。第一个系数是

$$
l_0=\int_{\mathbb S^2}C B_0\,\mathrm d\omega
=C\sqrt{4\pi}.
$$

其余各项与常数正交，积分都是零。重建时 $l_0B_0=C$。这里的系数大于 $C$ 很正常，基函数本身也带有归一化因子。若用纯色贴图算出了很强的方向变化，就该检查方向和采样权重。

实际计算系数时，要考虑[每个纹素占据的立体角](https://www.rorydriscoll.com/2012/01/15/cubemap-texel-solid-angle/)。以立方体贴图为例，一个面上的点可写成 $(u,v,1)$，其中 $u,v\in[-1,1]$。设它到球心的距离为 $r=\sqrt{1+u^2+v^2}$。面元的面积乘上投影余弦 $1/r$，再除以距离平方，就得到它在球心处张开的立体角，因此

$$
\Delta\omega\approx\frac{\Delta u\,\Delta v}{r^3}.
$$

角落附近一个纹素覆盖的立体角约为面中心同样大小纹素的 $1/(3\sqrt3)$。六个面的权重加起来应当接近整个球面的面积 $4\pi$。

把逐个纹素的积分写成离散求和。$L_i$ 是第 $i$ 个纹素的线性颜色，$\omega_i$ 是中心方向。

$$
l_j\approx\sum_i L_i B_j(\omega_i)\Delta\omega_i.
$$

把所有纹素设为 1，零阶系数应接近 $\sqrt{4\pi}$。再分别点亮角落和中心的一个纹素，比较它们对零阶系数的贡献，就能检查权重是否正确。

### 漫反射辐照度的九项近似

9 个系数能用来给漫反射球打光，却很难用来还原一张环境贴图。关键是这两个任务里，要近似的函数不同。

忽略遮挡，记截断余弦为 $k(u)=\max(0,u)$。法线为 $\mathbf n$ 的表面接收的辐照度为

$$
E(\mathbf n)=\int_{\mathbb S^2}L(\omega)
k(\mathbf n\cdot\omega)\,\mathrm d\omega.
$$

转动法线，相当于把一个覆盖半球的余弦核在环境贴图上转动。这是球面上的卷积。把光照和辐照度都投影到球谐基上，卷积就变成了[逐阶相乘](https://graphics.stanford.edu/papers/envmap/envmap.pdf)。同一阶的所有系数乘同一个数。

$$
\begin{aligned}
E_{\ell m}&=A_\ell\,l_{\ell m},\\
A_0&=\pi,\quad A_1=2\pi/3,\\
A_2&=\pi/4,\quad A_3=0.
\end{aligned}
$$

乘上 Lambert 漫反射的 $\rho/\pi$ 后，零阶的常量光照只乘 $\rho$，一阶和二阶分别还要乘 $2/3$ 和 $1/4$。更高阶仍有非零项，但已经很弱。零到二阶合起来只有 $1+3+5=9$ 个系数，却能保留漫反射明暗的主要变化。

![左侧为精确积分的漫反射球，右侧为二阶球谐近似](/images/games202/06-radiance-transfer/p24-irradiance.png)
*保留零、一、二阶共 9 项，已经能很好地近似图中的漫反射辐照度。用同样的 9 项重建原始环境贴图，细节会少得多。 [第 6 讲 · p.24](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_06.pdf#page=24)*

把[零阶](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_06.pdf#page=22)、[一阶](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_06.pdf#page=23)和上面这张二阶的球并排看。只留常数项时，球面上处处一样亮，课件给出的均方根误差（RMS）是 25%。加上 $x,y,z$ 三项，朝向亮窗户的半边亮起来，误差降到 8%。再允许 $xy$、$z^2$ 这一类二次变化，误差降到约 1%。

这里的 1% 只对应[同一环境下的漫反射辐照度](https://graphics.stanford.edu/papers/envmap/)。天空中一块很小的亮斑也可以随余弦缓慢地影响不同朝向的漫反射面。换成镜面球，能不能看清那块亮斑的边界就很重要了。

#### 截断余弦核的卷积系数

把法线旋转到北极，令 $u=\cos\theta$。余弦核绕极轴对称，方位角积一圈得到 $2\pi$，下半球的权重为零。第 $\ell$ 阶的[卷积系数](https://graphics.stanford.edu/papers/envmap/)可以用勒让德多项式 $P_\ell$ 写成

$$
A_\ell=2\pi\int_0^1 uP_\ell(u)\,\mathrm du.
$$

代入 $P_0=1$ 和 $P_1=u$，分别得到 $\pi$ 和 $2\pi/3$。到二阶时，$P_2=(3u^2-1)/2$，积分变成 $\pi(3/4-1/2)=\pi/4$。

用一片上亮下暗的天空试算。令 $L(\omega)=1+0.6\omega_z$，其中常数是零阶，$\omega_z$ 是一阶。反照率为 1 的白球上，输出就是 $1+0.4n_z$。球顶、赤道和球底分别是 1.4、1、0.6。天空的上下亮度差为 1.2，到了球面上只剩 0.8。

再看[课件里的矩阵乘法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_06.pdf#page=25)。表中前 9 个基函数最高只有二次项，把光照系数和 $A_\ell$ 乘进去，就得到关于法线分量的二次多项式。令 $\tilde n=(n_x,n_y,n_z,1)^\mathsf T$，可以写成 $\tilde n^\mathsf T M\tilde n$。最后补的 1 让矩阵也能表示常数项和一次项。每个颜色通道一张 $4\times4$ 矩阵，换法线时只做乘加。

这个结论依赖于无遮挡的半球积分。如果屋里只开了一条窗缝，太阳方向稍微变化，墙上的一个点就可能从阴影里进入阳光下。即使墙是漫反射的，可见性也会给方向分布带来高频变化。

### 预计算辐射传输

这时再回到屋檐下的白球。只要球和屋檐都不动，换一片天空也不会改变被屋檐挡住的方向，可以把它们提前算进去。

对于反照率为 $\rho$ 的漫反射表面，把可见性和余弦项合成传输函数

$$
T_p(\omega)=V(p,\omega)\,k(\mathbf n_p\cdot\omega).
$$

将环境光的展开式代入渲染方程，交换求和与积分的顺序，就得到预计算辐射传输（PRT）在漫反射情况下的形式。

$$
\begin{aligned}
t_{p,j}&=\int_{\mathbb S^2} B_j(\omega)T_p(\omega)\,\mathrm d\omega,\\
L_o(p)&\approx \frac{\rho}{\pi}\sum_j l_j\,t_{p,j}.
\end{aligned}
$$

预计算时，依次把每个基函数作为入射光分布，记下各点的响应 $t_{p,j}$。运行时，把当前环境光投影到同一组基上，得到全场景共用的光照向量 $\mathbf l$。每个点用自己的传输向量 $\mathbf t_p$ 与它点乘，再乘 $\rho/\pi$。RGB 三个通道分别计算。

#### 顶点的传输系数

从顶点向法线一侧均匀发出 $N$ 条射线。对每条射线判断有没有被挡住，算出方向和法线的余弦，再依次代入那 9 个基函数。半球上均匀采样的密度是 $1/(2\pi)$，于是

$$
t_{p,j}\approx\frac{2\pi}{N}
\sum_{s=1}^N B_j(\omega_s)\,V_s\cos\theta_s.
$$

同一条射线的可见性可以供 9 个系数一起使用。若按余弦加权采样，密度为 $\cos\theta/\pi$，权重里的余弦便被抵消。此时计算第 0 项，只需统计这些**按余弦加权抽出的射线**中有多少比例未被挡住，再乘 $\pi/\sqrt{4\pi}$。在单位白色环境下，乘回光照系数和 $\rho/\pi$，恰好得到反照率乘以这个未遮挡比例。

#### 可见比例相同的两个点

设两处桌面的法线都沿 $+z$。一处只看得见 $x>0$ 的半边天空，另一处只看得见 $x<0$ 的半边。每处都是一半敞开，一半遮住，余弦加权以后也仍是各占一半。在单位白色环境下，两处白纸的出射辐亮度都是 0.5。这一项正是[环境光遮蔽](#环境光遮蔽的余弦权重)要估计的量。

把刚才的天空转到水平方向，令 $L=1+0.6x$。取 $\rho=1$，在第一处对可见方向积分。常数部分仍给出 0.5，多出来的光有多少？把半球投到单位圆盘上，$z\,\mathrm d\omega=\mathrm dx\,\mathrm dy$，只看右半个圆。

$$
\begin{aligned}
\Delta L_o
&=\frac{0.6}{\pi}\int_0^1 2x\sqrt{1-x^2}\,\mathrm dx\\
&=\frac{0.4}{\pi}
\end{aligned}
$$

另一处的增量恰好反号。白纸的亮度就从同样的 0.5 变成约 0.627 和 0.373。按第 0 项算，两处都能看到一半天空。保留一阶中沿 $x$ 的那个系数，才分得清窗户开在哪边。

#### 旋转与光照变化

这里的基函数有正有负，传输系数也会有负数。举个最小的例子，光照向量 $\mathbf l=(4,2)$，两个点的传输向量分别为 $(1,0.5)$ 和 $(1,-0.5)$。省略共同的 $\rho/\pi$，结果是 5 和 3。把光照的第二项变为 $-2$，结果就换成 3 和 5。负号保留了方向差异，最后算出来的亮度仍是正的。

把环境光加亮一倍，$\mathbf l$ 也加倍，所有点的直接光随之加倍。若移动窗框，改变的却是各点的 $V(p,\omega)$，原来的 $\mathbf t_p$ 就不能照搬了。

[旋转整张环境贴图](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_06.pdf#page=37)时，同一阶内的系数会互相组合，不同阶之间不会混合。零阶保持原样，一阶的三个系数在统一的轴向约定下就像一个方向向量。把上面的天空倒过来，$0.6\omega_z$ 变成 $-0.6\omega_z$，球顶和球底的亮度也就互换了。若整个刚性物体只受自身遮挡，可以把光照反向旋转到物体局部坐标系计算。若是屋檐下的球单独滚到了空地上，哪怕球本身没变，屋檐造成的外部遮挡也变了。

![同一雕像依次使用无遮挡、考虑阴影和考虑相互反射的传输系数](/images/games202/06-radiance-transfer/p38-transfer.png)
*只算可见性时，褶皱和接触处变暗。预计算再包含表面间的反射，附近表面会把一部分光送回暗处。 [第 6 讲 · p.38](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_06.pdf#page=38)*

上式的 $T_p$ 只描述带阴影的直接光照。对固定几何和材质，几种光照叠加后的结果等于它们单独照明的结果之和。预计算每个基光照的响应时，还可以继续追踪反射路径，把间接光一并记入传输系数。

## 第 7 讲 · 实时全局光照（一）光泽表面的 PRT 与 RSM

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_07.pdf)

### 光泽表面的传输矩阵

[上一讲](#预计算辐射传输)求漫反射时，每个点存一个传输向量，和光照向量点乘，再乘 $\rho/\pi$ 就得到了反射的辐亮度。光泽表面有一点不同。光照没换，只挪动相机，同一个点的亮度也会变。要让相机能自由移动，预计算时就得留下出射方向这一维。

先把[漫反射的点积](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_07.pdf#page=8)写开。令 $L\approx\sum_i l_iB_i$，$T\approx\sum_jt_jB_j$，余弦和遮挡都收到 $T$ 里面，表面下方令 $T=0$。

$$
\begin{aligned}
\int_{\mathbb S^2}LT\,\mathrm d\omega
&\approx\sum_{i,j}l_i t_j
\int_{\mathbb S^2}B_i B_j\,\mathrm d\omega\\
&=\sum_i l_i t_i.
\end{aligned}
$$

这一步在整个球面上用到了正交性。只截上半球，常数项和 $z$ 这一项相乘后积分就不再为零。把看不见的方向填上零，再使用完整球面的基，才能直接消掉交叉项。

现在固定一个入射基函数 $B_i$，将它在光泽表面上产生的出射分布 $T_i(\omega_o)$ 也做一次球谐展开。

$$
T_i(\omega_o)\approx\sum_j t_{ji}B_j(\omega_o).
$$

代入 $L_o(\omega_o)\approx\sum_i l_iT_i(\omega_o)$，将同一个出射基函数的系数合并。

$$
\begin{aligned}
c_j&=\sum_i t_{ji}l_i,\\
L_o(\omega_o)&\approx\sum_j c_jB_j(\omega_o).
\end{aligned}
$$

传输矩阵的第 $i$ 列就是第 $i$ 个基光照产生的出射光系数。矩阵乘上入射光向量以后，得到的仍然是一组系数。

例如只留两个入射基和两个出射基。

$$
\begin{bmatrix}c_0\\c_1\end{bmatrix}
=\begin{bmatrix}1&0.2\\0.3&0.5\end{bmatrix}
\begin{bmatrix}4\\2\end{bmatrix}
=\begin{bmatrix}4.4\\2.2\end{bmatrix}.
$$

第一列贡献 $(4,1.2)$，第二列贡献 $(0.4,1)$。沿 $\omega_o$ 看过去，最后还要算 $4.4B_0(\omega_o)+2.2B_1(\omega_o)$。只转相机时，前面的矩阵乘法甚至可以省掉，只重新算这一步。

#### 多次反射与存储开销

看[课件里的焦散](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_07.pdf#page=12)。光照到桌子上，可能直接落在桌面，也可能先穿过玻璃杯折射到一小块区域，最后才反射进眼睛。预计算时，可以分别记录这几类路径对同一组基光照的响应，再把它们相加。

假如第一类路径产生传输矩阵 $M_0$，第二类产生 $M_1$，两者同时存在时的输出是 $(M_0+M_1)\mathbf l$。只要两类贡献都能用所选的基表示，运行时就只需读相加后的矩阵。增加反弹次数主要增加预计算的工作量。移动玻璃杯则改变了整条路径，需要更新传输。

比较费的是存储。保留 16 项、用单精度浮点数表示，5 万个点的单通道漫反射传输占 $50000\times16\times4$ 字节，约 3.2 MB。换成光泽表面，每个点要存 $16\times16$ 个数，共 51.2 MB。入射和出射的基数同时翻倍，存储还要再乘 4。

### 高频光照与 Haar 小波

![同一茶壶在低频球谐光照和小波光照下的阴影](/images/games202/07-rsm/p23-wavelet.png)
*茶壶下方的阴影有几条清晰的边缘。只保留低阶球谐时，这些方向变化被平滑掉了。 [第 7 讲 · p.23](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_07.pdf#page=23)*

球谐基覆盖整个球面。窄小的光源、锐利的阴影需要很多高阶项。Haar 小波同时区分位置和尺度，可以把较大的系数保留下来，用更少的数据描述局部突变。无论用哪一种基，移动遮挡物或更换参与反射的材质，都可能改变预先算好的传输。

用四个相邻的亮度值 $(8,8,2,2)$ 看 [Haar 小波](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_07.pdf#page=20)保留了什么。为方便心算，取一对数的均值和半差，省略正交归一化的常数。

1. 两两分组，得到均值 $(8,2)$、半差 $(0,0)$。每一组内部都不需要细节项。
2. 再对 $(8,2)$ 取均值和半差，得到整体亮度 5 和两侧差异 3。
3. 重建时用 $5+3=8$ 和 $5-3=2$ 还原左右两组，各自的细节为零，复制一次就回到了原图。

若亮斑只落在第一格，细尺度的半差就有可能非常大。[Ng 等人的方法](https://graphics.stanford.edu/papers/allfreq/)根据这张环境图里系数的大小挑选要保留的项。换一张贴图，入选的位置和尺度也会变。这就是课件里「非线性近似」的来源。小波变换本身仍是线性的。

#### 光照、可见性与材质的三重积

若还想单独换材质，可以把光照、可见性、含余弦的材质响应分别展开。这时要算三个基函数乘积的积分，两个基之间的正交关系不足以直接化成点积。[小波三重积](https://graphics.stanford.edu/papers/allfreqmat/)可以利用基函数在许多区域互不重叠的特点，跳过大量为零的组合。

例如选同一组实正交归一基，分别记光照、可见性、材质响应的系数为 $l_i,v_j,g_k$。固定观察方向后，出射辐亮度可近似写成

$$
\begin{aligned}
C_{ijk}&=\int_{\mathbb S^2}B_iB_jB_k\,\mathrm d\omega\\
L_o&\approx\sum_{i,j,k}l_i v_j g_k C_{ijk}
\end{aligned}
$$

例如 $B_0=1/\sqrt{4\pi}$，$B_1$ 是任意一个归一化的非常数球谐基。虽然 $B_0$ 和 $B_1$ 正交，三重积 $C_{011}=1/\sqrt{4\pi}$ 却不为零，因为 $B_1^2$ 在球面上的积分恰好为 1。若提前把可见性和材质乘好，仍然可以做点积，不过换材质时要重新预计算。

### 轴对称球谐函数与球面高斯

可以把球面切成小块，每块记一个常数。也可以沿一根轴，让响应只随偏离这根轴的夹角变化。[课件提到的轴对称球谐函数（ZH）与球面高斯（SG）](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_07.pdf#page=19)都能利用这种轴对称性。一个球面高斯常写成

$$
G(\omega)=a\exp[\lambda(\mu\cdot\omega-1)]
$$

这里 $\mu$ 是单位方向，$\lambda>0$。正对灯时，点积为 1，亮度恰好为 $a$。偏开 $60^\circ$ 后，亮度只剩 $a e^{-\lambda/2}$。固定 $a$ 再增大 $\lambda$，峰值不变，亮斑变窄，积分得到的总量也会减小。

两个这样的函数相乘时，指数相加，和 $\omega$ 有关的部分仍然是一个向量与 $\omega$ 的点积。合成后的轴向由 $\lambda_1\mu_1+\lambda_2\mu_2$ 决定，向量恰好抵消时还会得到常数。[半透明材质的例子](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_07.pdf#page=24)利用了[这种便于相乘和积分的形式](https://cg.cs.tsinghua.edu.cn/people/~kun/papers/GaussianTranslucent.pdf#page=5)。遇到轮廓很复杂的环境光，就要用多个这样的亮斑去拟合。

### 反射阴影图（RSM）

PRT 可以换光照，但移动遮挡物往往得重算传输。动态场景里如果只考虑一次间接光，可以利用每帧生成的阴影图。

看[直接光与一次间接光的对照](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_07.pdf#page=31)。假设灯照亮了红墙上的 $q$，再由 $q$ 反射到白瓷壶上的 $p$。从灯的位置画深度图时，已经找到了 $q$。Reflective Shadow Maps（RSM）把每个纹素覆盖的一小块受光面当作次级光源，因此还要多记几个量。

| 记录的量 | 在第二遍渲染里的用途 |
| --- | --- |
| 深度 | 为灯选择最近的表面，也可以照常查询直接阴影 |
| 世界坐标 $q$ | 和接收点 $p$ 相减，得到方向和距离 |
| 世界空间法线 $\mathbf n_q$ | 判断小面片朝哪边发光 |
| 反射通量 $\Phi_q$ | 已经包含入射光的强弱、面片覆盖的范围和它的反照率 |

位置也可以由光源的深度和逆变换重建。记通量时要先约定是否已经乘了反照率。若纹理里写的是红墙反射出去的通量，给壶着色时只剩壶自己的材质要算。再乘一次墙的颜色，红色就会被算两遍。

![反射阴影图中的深度、世界空间位置、法线和光通量四个缓冲](/images/games202/07-rsm/p39-rsm.png)
*深度确定光源能看到的表面，位置和法线确定光照方向与距离，通量记录每个面片能反射多少光。 [第 7 讲 · p.39](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_07.pdf#page=39)*

#### 从通量到接收点的辐照度

设 $r=\|q-p\|$，$\theta_p$、$\theta_q$ 分别是两端法线与指向另一端的连线之间的夹角。记 $c_p$、$c_q$ 为两个余弦截断到非负后的值。面积元 $\mathrm dA_q$ 在 $p$ 处张开的立体角为

$$
\mathrm d\omega_p=\frac{c_q}{r^2}\,\mathrm dA_q.
$$

把方向积分换成面积积分后，接收点的余弦项 $c_p$ 还在。假设 $q$ 是一小块面积为 $A_q$ 的漫反射表面，反照率为 $\rho_q$。若它接收的通量为 $\Phi_q^{\rm in}$，反射出去的通量就是 $\Phi_q=\rho_q\Phi_q^{\rm in}$，出射辐亮度约为 $\Phi_q/(\pi A_q)$。乘上面片占的立体角，面积恰好约掉。

$$
\begin{aligned}
\Delta E_p&\approx\frac{\Phi_q}{\pi}\frac{c_p c_q}{r^2}\,V(p,q),\\
\Delta L_o(p)&\approx f_r(p,\omega_{pq},\omega_o)\,\Delta E_p.
\end{aligned}
$$

![微小面片在接收点张开的立体角和两端的夹角](/images/games202/07-rsm/p35-patch.png)
*一个余弦来自接收面的朝向，另一个来自发光面片的投影面积。任何一端背向另一端，贡献都为零。 [第 7 讲 · p.35](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_07.pdf#page=35)*

这里 $\omega_{pq}$ 从 $p$ 指向 $q$，$V(p,q)$ 表示两点之间的可见性。为什么有些 RSM 公式的分母却是 $r^4$？令 $\mathbf d=q-p$，用 $[x]_+=\max(0,x)$ 表示截断。由于 $\mathbf d$ 的长度是 $r$，

$$
\frac{c_p c_q}{r^2}
=\frac{[\mathbf n_p\cdot\mathbf d]_+
       [\mathbf n_q\cdot(-\mathbf d)]_+}{r^4}.
$$

用位移向量代替单位方向后，两个点积各多出一个 $r$，恰好抵消分母里多出来的 $r^2$。[两种写法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=3)描述的是同一个几何关系。保持两端的夹角、通量和可见性不变，把距离增大到两倍，贡献降到原来的四分之一。

还有一个检验通量单位的办法。把同一小块墙细分成四个等面积的纹素，光照、距离和角度近似不变，每个纹素的反射通量应当缩小到 $1/4$。若把辐亮度直接当作通量，墙会随阴影图分辨率提高而越来越亮。

举个有单位的例子。墙面小块反射出 $\pi$ W 的通量，两端相距 2 m，墙正对着接收点，壶身法线与墙的方向成 $60^\circ$。中间无遮挡时，这块墙贡献的辐照度是 $1\times1\times0.5/4=0.125$ W/m²。若壶身是反照率 0.8 的漫反射表面，出射辐亮度还要乘 $0.8/\pi$。这里的两次除以 $\pi$ 分别来自墙和壶，两块表面各散射了一次。

#### 采样与漏光

遍历整张 RSM 代价很高，可以在 $p$ 投到光源图上的位置附近多取一些样本，再按采样概率加权。这样更容易找到距离近、贡献大的面片。不过，光源图上紧挨着的屋檐和地面，在三维空间里可能相隔几米。

[采样图](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_07.pdf#page=38)里越靠近中心，点越密，画出来的圆反而越小。圆的大小表示每个样本要替多少邻居贡献能量。假设只有两块墙，贡献是 3 和 1，分别以 0.75 和 0.25 的概率抽到。若直接平均，期望为 2.5。先把贡献除以被抽到的概率，无论抽到哪一块，估计值都是 4，和遍历得到的总和相同。

这里有个前提，每一块有贡献的墙都得有被抽到的机会。为了实时性把采样范围截在一小圈内，远处一整面很亮的墙就可能完全消失。增加圈内的采样数能减小抖动，恢复不了圈外的光。

RSM 只保证光源看得见 $q$，没有记录 $p$ 与 $q$ 之间的遮挡。省略 $V(p,q)$ 就会漏光。[手电筒的例子](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_07.pdf#page=40)里，光照方向一变，只需要更新这一盏灯的 RSM。如果场景里同时有很多盏灯，逐灯查图的开销就很明显了。

## 第 8 讲 · 实时全局光照（二）LPV、VXGI 与 SSAO

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf)

### 光照传播体（LPV）

RSM 记录了哪些表面被光源照亮。若每个着色点都去遍历这些面片，相邻的两个点就会重复计算许多相近的入射光。Light Propagation Volumes（LPV）把场景划分成三维网格，让落在同一区域的点共享一份光照分布。

![虚拟光源根据所在位置注入规则三维网格，箭头表示发光方向](/images/games202/08-voxel-gi/p10-injection.png)
*同一格里的虚拟光源可以合并，但还要保留光主要朝哪个方向传播。 [第 8 讲 · p.10](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=10)*

1. **生成**。从光源视角的 RSM 取出受光面片，把它们当作虚拟光源。
2. **注入**。按位置把光源放进网格，叠加格内的方向分布，用零阶和一阶球谐的 4 个系数表示每个颜色通道。
3. **传播**。每个格子接收六个相邻格子穿过公共面的光，再把合并后的分布投影回球谐基。重复几轮，光就能传到更远的格子。
4. **着色**。在着色点附近查询并插值网格中的入射光，根据表面法线和材质计算间接光照。

#### 光的传播方向与传播距离

设一块白板正面受光，背面是暗的。一个格子只存一个 RGB，下一轮六个邻居都有可能收到光。保留一阶球谐项能分清正面和背面，但仍然很难表示贴着板边的锐利分界。

从相邻格子收光时，也不能给六个邻居各复制一整份能量。站在格心看，一个面只占球面方向的一部分。要估计朝这片立体角传播的那部分光，再把来自各面的结果合在一起。实际迭代常用两份网格，读上一轮、写下一轮，避免同一轮内的更新顺序影响光能传到的距离。

[沿直线传播时辐亮度不变](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=7)，和[上一讲的距离平方衰减](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_07.pdf#page=36)矛盾吗？对着一扇亮窗退后几步，如果忽略空气的吸收和散射，沿光线看到的窗户亮度没变。变小的是窗户占据的立体角，因而接收到的辐照度变小了。

传播三轮就相当于反射三次吗？光在空气中穿过几个格子，仍然可以只在出发的那面墙上反射过一次。

假设只沿坐标轴向相邻格传播，光从格子 $(0,0,0)$ 传到 $(2,1,0)$ 至少要三轮。把每个格子的边长减半，同一段物理距离至少要六轮。提高分辨率既增加存储量，也可能让固定轮数能覆盖的距离变短。

[墙边漏光](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=13)可能早在注入时就出现了。假设墙厚 5 cm，格子边长 30 cm，墙两侧的点可能落进同一格。即使方向完全正确，查询同一份光照时也分不清它们在哪一侧。增大传播轮数会把这份错误传得更远。提高空间分辨率、另外记录格子之间的遮挡，才是在处理这个问题。

![LPV 与参考结果中屋檐背光面的明暗差异](/images/games202/08-voxel-gi/p13-leaking.png)
*屋檐薄于网格尺寸时，同一格可能跨过屋顶的两面，背光侧也取到了亮面的光照。 [第 8 讲 · p.13](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=13)*

### 体素锥追踪与 VXGI

LPV 先把受光表面的光传播到邻近网格，VXGI 则从着色点沿需要的方向去找受光表面。Voxel Global Illumination（VXGI）先把场景体素化，记录受光体素内的光照、法线分布等信息，再把细层的信息逐级合并到粗层。

从相机可见的表面点出发，一个方向附近的一束光可以用锥体近似。设锥体半角为 $\beta$，距离顶点 $s$ 处的截面直径为

$$
d(s)=2s\tan\beta.
$$

![锥体离开着色点后逐渐变宽，查询的体素层级也逐渐变粗](/images/games202/08-voxel-gi/p20-cone.png)
*靠近顶点时取小体素，走远后用大体素代表一片区域。越粗糙的材质使用越宽的反射锥。 [第 8 讲 · p.20](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=20)*

沿锥体前进，按截面大小选择相近的体素层级，累积光照和不透明度。前面已经被挡住的部分，后面就少贡献一些。对有明显高光的表面，可以沿镜面反射方向追踪一个锥体。漫反射接收整个半球的光，需要用多个方向的锥体覆盖半球。

设最细一级体素边长为 5 cm，$\tan\beta=0.1$。前进 0.25 m 时截面直径为 5 cm，可以查最细层。走到 1 m 时直径为 20 cm，已经横跨四个最细体素，可以查粗两级的结果。若厚度只有 2 cm 的墙在体素化时就没被正确记录，后面再把追踪步子缩小也挡不住漏光。

#### 不透明度与透射率

[锥体追踪](https://research.nvidia.com/publication/2011-09_interactive-indirect-illumination-using-voxel-cone-tracing)需要同时近似一束方向上能看见什么，以及从那里能收到多少光。设第 $i$ 步查到不透明度 $\alpha_i$ 和已乘过不透明度的颜色 $C_i$，进入这一步时尚未被挡住的比例为 $T_i$，初值为 1。

$$
\begin{aligned}
C&\leftarrow C+T_i C_i,\\
T_{i+1}&=T_i(1-\alpha_i).
\end{aligned}
$$

第一层树叶遮住 60%，第二层又遮住剩余部分的一半，背景只剩 $0.4\times0.5=0.2$ 的权重。这里已经做了一次近似。若两层叶片上的孔洞刚好对齐，实际穿过去的光就可能更多。粗层体素里的平均不透明度没有记录孔洞在截面上的具体位置。

用层级来追踪的好处还在于步子可以跟着截面变大。若每一步都走当前直径的一半，上面的例子在距离 1 m 时走 10 cm，在 2 m 时走 20 cm。距离越远，查询间隔越大。非常窄的镜面锥享受不到多少这种好处，还得尽可能保留细节。

这两种方法都受三维网格分辨率限制。三个方向的间距都减半，均匀网格就需要 8 倍的存储空间。

### 环境光遮蔽的余弦权重

假设间接光从各方向照来时一样亮，记为 $L_a$，表面为反照率 $\rho$ 的漫反射材质。把与方向无关的部分移到积分外面，就有

$$
\begin{gathered}
A(p)=\frac{1}{\pi}\int_{\Omega^+}
V(p,\omega)\cos\theta\,\mathrm d\omega,\\
L_{\rm ind}(p)\approx\rho L_a A(p).
\end{gathered}
$$

这里 $A$ 表示环境光的**可见比例**。半球上 $\cos\theta$ 的积分恰好为 $\pi$，完全敞开时 $A=1$。遮挡比例才是 $1-A$。

这里把被挡住的方向当作全黑，红墙和蓝墙在 AO 里没有区别。若沿所有方向一直追踪，封闭房间里的点又总会碰到墙，$A$ 处处为 0。实际常[给遮挡设一个半径](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=39)，只考虑接触处附近的几何。

![单位半球上的微小立体角投影到切平面形成面积元](/images/games202/08-voxel-gi/p36-projected-angle.png)
*投影后的面积元是 cos θ dω。整个半球投影成单位圆盘，面积为 π。 [第 8 讲 · p.36](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=36)*

挡住头顶一小块天空，比挡住地平线附近同样大的立体角损失的光多。还可以从采样的角度看这个权重。若按 $p_\Omega(\omega)=\cos\theta/\pi$ 抽取方向，$A$ 就等于这些方向上 $V$ 的期望，直接统计可见样本的比例即可。若在半球上均匀抽取方向，采样密度为 $1/(2\pi)$，要把每次的可见性乘上 $2\cos\theta$ 再取平均。

如果说能看到一半天空，收到的环境光一定也是一半吗？假设天空只开放一个绕法线、半顶角为 $60^\circ$ 的圆锥。它占上半球立体角的一半，投影到切平面却是半径 $\sin 60^\circ$ 的圆盘，因此

$$
A=\frac{\pi\sin^2 60^\circ}{\pi}=\frac34.
$$

反过来只挡住这个锥体，开放外面一圈，同样露出一半天空，收到的光却只剩 $1/4$。

### 屏幕空间环境光遮蔽（SSAO）

把遮挡测试放到[屏幕空间](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=25)，若每个像素固定查 16 次深度，场景中增加几个三角形并不会增加这一步的查询次数。代价是视野外和前景背后的表面都查不到。

SSAO 先从当前像素的深度还原出位置，在附近取样。把样本投回屏幕，如果样本比深度缓冲中记录的表面更远，就把它当作可能被遮挡的样本。

假设约定相机前方的距离为正，用同一单位的线性深度做比较。桌面上的着色点离相机 3 m，采样半径是 20 cm。一个附近的样本投影到像素 $u$，自身深度为 3.08 m。

| $u$ 处的深度 | 从相机能确定的事 | 局部 AO 的判断 |
| --- | --- | --- |
| 3.15 m | 样本在第一层表面前 | 这次测试没有发现遮挡 |
| 3.02 m | 样本藏在附近表面后 | 计入可能的遮挡 |
| 1.00 m | 一件前景物体挡住了相机 | 深度差远超采样半径，降低权重 |

第二行也没有证明从桌面到样本的线段撞到了物体。相机看不到它，可能只是它落在一张很薄的纸后面。这个近似在深度突然跳变的轮廓上最容易失败。实际比较时还会留一个小偏移，避免把同一片表面上的舍入误差算作遮挡。

![三个局部采样球与深度缓冲形成的可见表面相交](/images/games202/08-voxel-gi/p42-depth-test.png)
*深度缓冲只给出最前面一层。红线后方即使是空的，深度比较也可能把样本判成落在物体内部。 [第 8 讲 · p.42](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=42)*

想象一张完全空旷的地板。以地板上一点为球心随机取样，几乎一半的样本会落到地板下方。若直接拿这部分比例当作环境遮蔽量，空地也会变得灰蒙蒙的。

选取球的半径，等于给局部遮挡划定一个距离范围。半径过大，前景很容易把实际相距很远的背景压暗，轮廓周围出现黑晕。样本太少时，可以随机旋转采样方向，把重复条纹变成噪声，再用保留深度边界的滤波降低噪声。

[课件里的球形采样](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=41)以一半作为基准，落在表面后的样本超过一半才开始压暗。若有法线，就能把采样范围转到法线上方的半球，减少这种误判。即使改成半球，球内随机位置的统计也会受取样距离影响，和前面按余弦加权的方向积分仍有区别。

### 基于地平线的环境光遮蔽（HBAO）

HBAO（Horizon-Based Ambient Occlusion）把表面周围切成若干竖直截面。沿一个截面向外走，从着色点看过去，近处矮墙的仰角为 $35^\circ$，后面高楼的仰角只有 $20^\circ$。从这个方位看，楼顶已经藏在矮墙后面，不能把两个角度相加。保留最高的轮廓，再计算它相对局部切线遮住了多大的角度。换几个方位重复，就能估计整个半球的遮挡。

[原始 HBAO 的推导](https://developer.download.nvidia.com/presentations/2008/SIGGRAPH/HBAO_SIG08b.pdf#page=16)用仰角 $\alpha$ 从参考平面往上量。暂时忽略距离衰减，局部切线仰角为 $t$，最高遮挡仰角为 $h$，这个方位上被挡住的立体角按单位方位角计算为

$$
\int_t^h\cos\alpha\,\mathrm d\alpha
=\sin h-\sin t
$$

例如 $t=0^\circ,h=35^\circ$，结果约为 0.574。这个余弦来自球面面积元。余弦加权的 AO 还要考虑接收面的朝向。法线正朝上时，仰角为 $\alpha$ 的光还得乘 $\sin\alpha$，因此被挡住的光占比为

$$
\frac{\int_0^{35^\circ}\!\sin\alpha\cos\alpha\,\mathrm d\alpha}
{\int_0^{90^\circ}\!\sin\alpha\cos\alpha\,\mathrm d\alpha}
=\sin^2 35^\circ\approx0.329.
$$

同一道地平线，遮了这个方位 57.4% 的立体角，却只挡了约 32.9% 的均匀环境光。

回看课件里同一个地下车库的[无 AO](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=48)、[SSAO](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=51) 和 [HBAO](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=52)。先盯住柱脚与地面接触的地方，再看远处箱子的轮廓。前者变暗会让柱子看起来更贴地，后者若沿着整个轮廓浮出一圈暗边，就要检查采样半径和深度突变处的处理。

## 第 9 讲 · 实时全局光照（三）SSDO 与屏幕空间反射

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf)

### 屏幕空间方向遮蔽（SSDO）

沿用上一讲的假设，被挡住的方向完全没有光，墙角只会变暗。可如果挡住天空的是一面晒着太阳的红墙，墙脚的地面还应该被染红。

Screen Space Directional Occlusion（SSDO）保留采样方向。从着色点往上半球中的某个方向看，如果附近没有遮挡，可以接收该方向的远处光照。如果先碰到另一块表面，就从已渲染的直接光照图中读取它的颜色，近似它反射回来的间接光。

![环境光遮蔽与方向遮蔽在同一凹陷处计算光照，右图保留遮挡物反射的光](/images/games202/09-screen-space/p14-directional.png)
*左图只保留从外部进入的光。右图把凹陷另一侧的受光表面也当成光源。 [第 9 讲 · p.14](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=14)*

把方向分为可见集合 $\Omega_v$ 和被局部表面挡住的集合 $\Omega_b$，令 $W=f_r\cos\theta$，可以写成

$$
\begin{aligned}
L_o(p)&\approx \int_{\Omega_v}L_{\rm env}W\,\mathrm d\omega\\
&\quad+\int_{\Omega_b}L_o^{\rm dir}(q\to p)W\,\mathrm d\omega.
\end{aligned}
$$

$q$ 是遮住环境光的那块表面。这里有个近似容易被忽略。缓冲里存的是从 $q$ 到相机的光，积分里要的是从 $q$ 到 $p$ 的光。若 $q$ 是漫反射表面，两个方向的颜色相同。换成有高光的材质，直接复用颜色就可能把朝向相机的高光也算进间接光里。

沿用[上一讲](#环境光遮蔽的余弦权重)的圆锥例子。按余弦加权后，能看到天空的方向占 $3/4$，被红墙挡住的方向占 $1/4$。设天空的线性 RGB 是 $(1,1,1)$，墙朝地面反射的辐亮度是 $(0.8,0.1,0.1)$，地面为反照率 1 的理想漫反射。只算遮蔽得到 $(0.75,0.75,0.75)$，再加上墙的贡献，就变成 $(0.95,0.775,0.775)$。墙脚便有了红色。

#### 深度、法线与直接光照

顺着[课件里从 $p$ 出发的一簇射线](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=13)看。先只画直接光，把线性颜色、法线和深度分别留在缓冲里。给地板着色时，在它上方取一个空间样本 $s$，把 $s$ 投影回屏幕，沿该像素的相机射线读出可见表面点 $q$。

- **深度**告诉我们 $q$ 是否在 $s$ 前面，以及它大致离地板多远。样本藏在很远的前景后面时，不宜把前景当成局部光源。
- **位置和法线**用来检查 $p$ 与 $q$ 是否相向。即使红墙在相机里很亮，背向地板的那一面也不能直接照亮它。
- **颜色**要取 $q$ 已经受光的结果。红墙在阴影里时，反照率仍是红色，能送给地板的光却很少。只读反照率会让一面没被照亮的墙自己发光。

这里的 $q$ 是相机沿视线看到的第一个点，未必正好躺在 $p$ 到 $s$ 的线段上。看[第 17 页转动薄板的例子](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=17)，薄板朝向相机时有许多纹素可以供地面采样。转到侧面，屏幕里只剩一条细线，地面的染色就容易忽强忽弱。这也是为什么把采样半径加大不能替代真正的求交。

### 屏幕空间反射（SSR）

![将着色结果、法线和深度作为输入，计算屏幕空间反射后再合成](/images/games202/09-screen-space/p33-buffers.png)
*上排是已有的三个缓冲。右下只保留找到的反射颜色，左下是合成结果。 [第 9 讲 · p.33](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=33)*

屏幕空间反射（Screen Space Reflection，SSR）从相机可见点 $p$ 出发，使用深度恢复位置，用法线和观察方向计算反射方向 $\mathbf r$。反射光线可写为 $p+t\mathbf r$。

若 $\mathbf v$ 从表面指向相机，打到表面的观察射线方向是 $-\mathbf v$。将它沿法线的分量翻转，得到 $\mathbf r=2(\mathbf n\cdot\mathbf v)\mathbf n-\mathbf v$。位置、法线和方向要在同一个坐标系下运算。用相机空间位置配世界空间法线，静止的一帧可能看不出错，转动相机时倒影就会偏离物体。

起点本来就在深度图上。沿法线稍作偏移，并避开最初落在原像素内的一段，可以减少自相交。随后要找的是沿反射方向**最先**通过测试的表面，不能在所有候选里挑一个离相机最近的。

沿光线取样，把每个样本投到屏幕上，比较光线和场景的深度。在三维空间里沿光线等距前进，投影到屏幕上的步长会变，近处可能一步跨过好几个像素，远处又在同一个像素里查了好几次。也可以沿[投影后的线段逐像素前进](https://jcgt.org/published/0003/04/04/paper-lowres.pdf#page=4)，再用透视校正还原经过每个像素时的深度范围。

#### 屏幕空间步进与透视校正

假设一段光线两端的正相机深度为 2 m 和 6 m。透视投影下，在屏幕线段上取插值参数 $s$，线性变化的是深度的倒数。

$$
\frac{1}{z(s)}=\frac{1-s}{2}+\frac{s}{6}.
$$

屏幕中点处 $z=3$ m，直接平均却得到 4 m。如果这里恰好有一堵深度 3.5 m 的墙，两种算法会把光线放在墙的两侧。第 2 讲的[纹理插值](#图形管线与透视校正插值)也遇到了同一个问题。

#### 厚度与相交测试

光线从深度图的前面跑到了后面，一定发生了相交吗？假设反射光线一直在深度 5 附近，远处的墙深度为 10。当投影落在一根深度为 2 的栏杆上时，比较结果会突然翻转。光线其实一直在栏杆后面，只是这一刻相机能看见的表面从墙变成了栏杆。

一种处理方法是给深度图中的表面假定一个有限厚度。以随距离增大的线性深度为例，表面占据 $[z_s,z_s+\delta]$，只有光线在该像素内经过的深度区间与它重叠，才算候选交点。$\delta$ 太小会漏掉交点，太大又会把薄栏杆当成厚墙。

令 $\delta=0.1$ m，表面深度为 3.5 m。光线在像素内从 3.4 m 走到 3.7 m，两个端点都不在 $[3.5,3.6]$ 内，整段却和它有重叠。[按步长只检查离散点](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=34)会漏掉这种薄物体。

用前面的光线算一下这层厚度在屏幕上占多少像素。设深度从 2 m 变到 6 m 的一段光线正好投影了 42 个像素，墙铺满视野。倒数插值式可以反解成

$$
s=\frac32-\frac3z
$$

代入 3.5 和 3.6，得到 $s=9/14$ 和 $s=2/3$。乘以 42，光线在墙内的部分只占第 27 到第 28 个像素之间的距离。若每 4 个像素步进一次，刚好从 26 走到 30，只检查端点会漏掉整堵墙。用区间测试则能先保留这一段，再二分细查。深度本身不连续时，二分仍有可能收敛到轮廓边缘。

### 层次深度图（Hi-Z）

假设深度随距离增大。将相邻 $2\times2$ 个深度的**最小值**写入上一层，反复合并，得到深度金字塔。粗层的一个值代表这块区域内离相机最近的表面。

![不同层级的最小深度包围同一段可见表面，红线表示待追踪的光线](/images/games202/09-screen-space/p37-hierarchy.png)
*红色线段完全位于这一块的最近深度之前时，可以一次跳过整块。无法排除相交时再查看更细的层级。 [第 9 讲 · p.37](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=37)*

例如，光线穿过某个格子时，深度从 2 增加到 4。若格子里最近的表面深度为 5，整段光线都在表面前方，可以直接跳过。若四个深度分别为 3、7、7、7，平均值是 6，按平均值跳过就可能漏掉深度为 3 的栏杆。

**最小深度能排除一整块区域，却不能确认命中。** 栏杆可能在格子的左半边，光线从右半边穿过。遇到这种情况，要回到更细的层级继续查。

[第 38 到 45 页的红线](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=38)画出了整个过程。先算光线什么时候离开当前格子，再检查从入口到出口的这段深度。可以排除时，推进到格子边界，尝试用更粗一层继续走。无法排除时，留在候选区间里向更细一层查，直到回到单个像素。这样不必用最小的步长穿过整片空白。

这里用最小值的原因是它代表最近表面。若使用近处值大、远处值小的反向深度，构建同样意义的金字塔就要取最大值，比较方向也要跟着换。若光线朝相机走，入口未必比出口浅，比较时需要看整段的深度范围。

### 粗糙反射与重要性采样

看[雨后街道上的招牌](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=23)。同一片湿地面上，贴近物体的倒影比较清楚，远处的亮点却被拉成长条。假设从一个像素发出的反射方向偏差都是 $5^\circ$，走 10 cm 时，两条光线的横向间距约为 9 mm，走 5 m 就接近 44 cm。接触处的小范围方向变化仍会看到同一块表面，远处却可能已经跨过整个窗框。

另一个变化来自观察方向。斜看地面时，同样的方向分布投影到屏幕上的形状会被拉长。每个像素的法线和粗糙度也可能不同。[课件列出的几项要求](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=51)因此很难靠一个固定大小的圆形模糊核同时满足。

理想镜面只需沿一个反射方向查颜色。粗糙表面要在高光范围内采样多个方向。若方向 $\omega_j$ 按概率密度 $p_\Omega(\omega)$ 采样，沿该方向查到入射辐亮度 $L_j$，反射积分的估计为

$$
\hat L_o=\frac1N\sum_{j=1}^{N}
\frac{L_j\,f_r(\omega_j,\omega_o)\cos\theta_j}
     {p_\Omega(\omega_j)}.
$$

按 BRDF 重要性采样，更多光线会落在高光附近。除以采样密度是为了抵消某些方向被更频繁选中的影响。复用邻近像素的交点时，也要考虑样本原来是怎样生成的，以及它对当前点的贡献。

#### 邻近像素的交点复用

[随机屏幕空间反射](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=55)让不同像素各自追踪很少的光线。若邻点 $p'$ 找到了窗上的 $q$，当前点 $p$ 可以尝试复用它。此时入射方向要由 $q-p$ 重新归一化，再用 $p$ 自己的法线和粗糙度求权重。窗户可能恰好落在邻点的高光峰上，离当前点的峰却很远，两者不能直接做颜色平均。

覆盖范围大的样本可以查较粗一级的预滤波颜色，减少亮点忽明忽暗的现象。这里也用了 Mipmap，但和前面 Hi-Z 构建层级的方式很不一样。颜色可以平均，负责排除交点的深度必须保留最近表面。

沿一条无遮挡的光线，辐亮度在真空中保持不变。命中点朝 $p$ 发出的辐亮度，就是 $p$ 从该方向接收的辐亮度。用屏幕颜色代替这个值时，仍要留意前面 SSDO 中提到的观察方向差异。RSM 里出现的 $1/r^2$ 来自面片面积到立体角的转换。这里已经按方向采样，若再除一次距离平方，远处的倒影就会无故变暗。

![前景物体挡住了相机视线，镜面反射中相应部分缺失](/images/games202/09-screen-space/p46-hidden.png)
*反射光线需要看到物体背后的区域，当前帧的深度和颜色缓冲里却没有它。 [第 9 讲 · p.46](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=46)*

SSR 只能查询屏幕内、相机看得见的第一层表面。反射光线走出画面时，可以降低 SSR 权重，逐渐过渡到环境贴图。对照课件里的[直接截断](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=47)和[边缘淡出](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=48)，地砖上突兀的倒影边界会变软。缩小步长能改善交点精度，却无法恢复缓冲里缺失的几何。

窗框刚移出画面，地板上的倒影也跟着消失，通常是缺少屏幕外的信息。若窗框一直在画面内，倒影却断断续续，可以先查步长、厚度和深度约定。

## 第 10 讲 · 实时高质量着色（一）微表面模型与多次散射

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_10.pdf)

### BRDF 的物理约束

[基于物理的渲染](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_10.pdf#page=5)里，BRDF 描述入射辐照度对出射辐亮度的贡献。普通的被动、互易反射表面，有三个可以直接检查的性质。

- 给它增加一束光，不应得到负的反射贡献，所以 $f_r\ge0$。
- 交换灯和相机的方向，BRDF 满足 $f_r(\mathbf i,\mathbf o)=f_r(\mathbf o,\mathbf i)$。整张照片的亮度仍可能变化，光源强度、投影余弦等因素没有包含在这个等式里。
- 固定入射方向，沿所有出射方向收集的能量不能超过入射能量。因此单点的 BRDF 值可以大于 1，受约束的是下面这个积分。

$$
\int_{\Omega^+}f_r(\mathbf i,\mathbf o)(\mathbf n\cdot\mathbf o)\,\mathrm d\omega_o\le 1.
$$

对于不透明、无吸收的理想反射体，第三条的上界恰好取到。若有吸收，或像玻璃那样还会透射，单独的反射能量本来就会少一些。

### 单次散射的微表面模型

把一块粗糙表面放大，可以想象成许多朝向各异的小镜子。令 $\mathbf i$ 和 $\mathbf o$ 分别指向光源和观察者。一次镜面反射要把这两个方向连起来，小镜子的法线必须沿半程向量

$$
\mathbf h=\frac{\mathbf i+\mathbf o}{\|\mathbf i+\mathbf o\|}.
$$

宏观法线为 $\mathbf n$。当光源和观察者都在表面上方时，微表面镜面反射 BRDF 写成

$$
f_{\rm ss}(\mathbf i,\mathbf o)=
\frac{D(\mathbf h)\,F(\mathbf i,\mathbf h)\,G(\mathbf i,\mathbf o)}
{4(\mathbf n\cdot\mathbf i)(\mathbf n\cdot\mathbf o)}.
$$

- $D$ 是法线分布。朝向 $\mathbf h$ 的微表面越多，能把光送到观察者的面积就越大。
- $F$ 是菲涅尔反射率。这里用光线和微表面法线的夹角计算。沿水面看向远处时反射很强，低头看脚下时更容易看透水面。
- $G$ 是几何项。入射光可能先被旁边的微表面挡住，反射后的光也可能出不来，分别称为 shadowing 和 masking。

以光从空气进入折射率约为 1.5 的玻璃为例，正入射时 $F_0=((1.5-1)/(1.5+1))^2=0.04$。代入[第 5 讲](#brdf-积分查找表)的 Schlick 近似，入射方向与微表面法线夹角为 $60^\circ$ 时，反射率约为 $0.04+0.96(1-0.5)^5=0.07$。直到接近掠射时，反射率才会迅速升高。

[介质](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_10.pdf#page=12)和[导体](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_10.pdf#page=13)的两组曲线要分开读。未偏振光可以看成两个互相垂直的偏振分量各占一半。空气射向玻璃时，平行于入射面的分量在布儒斯特角附近会降到零，另一个分量仍在反射。Schlick 近似直接拟合平均趋势，不能从里面读出这两条曲线。

导体的折射率带有描述吸收的虚部，而且不同波长的反射率可以相差很大。金子在接近正面时更容易反射红、绿光，蓝光留下得少。到了掠射角，各通道的反射率都趋近 1，边缘的颜色就更接近入射光本身。

![相邻微表面分别挡住入射和出射路径](/images/games202/10-microfacet/p21-masking.png)
*掠射时更容易被相邻的峰挡住。常用的可分离 Smith 近似分别估计两段路径的可见比例，再取乘积。 [第 10 讲 · p.21](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_10.pdf#page=21)*

#### 半程向量与立体角的变换

分母里的 4 是怎么来的？固定光源方向，在单位宏观面积上，法线落在 $\mathbf h$ 附近的微表面面积为 $D(\mathbf h)\,\mathrm d\omega_h$，从光源看去的投影面积还要乘 $\mathbf i\cdot\mathbf h$。这部分表面反射的光落在多大的出射立体角内，取决于法线方向到反射方向的映射。

镜面法线转一个小角度，反射光在入射面内转过两倍角度。在球面上完整的[立体角换元](https://www.graphics.cornell.edu/~bjw/microfacetbsdf.pdf)是

$$
\mathrm d\omega_o=4|\mathbf i\cdot\mathbf h|\,
\mathrm d\omega_h.
$$

投影面积里那个点积因此被约掉，留下 $1/4$。再把入射光对应到宏观表面接收的辐照度、把出射光对应到观察方向上的辐亮度，分别要除以 $\mathbf n\cdot\mathbf i$ 和 $\mathbf n\cdot\mathbf o$。最后乘上反射率 $F$ 和双向可见比例 $G$，就是上面的单次反射模型。

### 法线分布函数与几何项

[法线分布函数](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_10.pdf#page=15)（Normal Distribution Function，NDF）里，$D(\mathbf h)\,\mathrm d\omega_h$ 表示一小段方向范围内的微表面总面积。斜面展开后比原来的面积大。把它们正投影回宏观切平面，每片乘一个余弦，面积加起来才是 1。

$$
\int_{\Omega^+}D(\mathbf h)(\mathbf n\cdot\mathbf h)\,\mathrm d\omega_h=1.
$$

令 $\theta_h$ 是 $\mathbf h$ 与宏观法线的夹角，记 $m=\cos\theta_h$，$\alpha$ 为粗糙度参数。Beckmann 在斜率空间采用高斯形状，GGX 保留更多倾斜的微表面。各向同性时，两者分别为

$$
\begin{gathered}
D_{\rm Beckmann}
=\frac{\exp(-\tan^2\theta_h/\alpha^2)}
{\pi\alpha^2 m^4},\\
D_{\rm GGX}
=\frac{\alpha^2}
{\pi[1+(\alpha^2-1)m^2]^2}.
\end{gathered}
$$

![Beckmann 和 GGX 的法线分布曲线在峰值附近接近，尾部衰减不同](/images/games202/10-microfacet/p18-ggx.png)
*GGX 也叫 Trowbridge–Reitz 分布。看远离中心的两侧，橙色曲线的尾部更长。 [第 10 讲 · p.18](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_10.pdf#page=18)*

取 $\alpha=0.2$，两种分布在 $\theta_h=0$ 时的值都是 $1/(\pi\alpha^2)\approx8$。密度可以大于 1，归一化的是上面的投影面积积分。

再取 $\theta_h=45^\circ$，此时 $\tan^2\theta_h=1$，$m^2=1/2$。Beckmann 的 $D$ 约为 $4.4\times10^{-10}$，GGX 约为 0.047。两个高光中心可以很接近，周围的亮度却差得很远。

[GGX 的推广 GTR](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_10.pdf#page=20)还把分母中控制衰减速度的指数当作参数。固定粗糙度，改变这个指数就能调节尾部。GGX 对应指数 2，下一讲 Disney 的清漆层会用到指数 1。建模时也要留意，界面上的粗糙度滑块 $r$ 常先变成 $\alpha=r^2$ 再代入公式，不能把两种参数的数值直接比较。

#### Smith 几何项

掠射时分母里的投影余弦很小，同时很多微表面已经被前面的凸起挡住。若只看法线分布 $D$，这些被遮住的微表面仍在贡献反射，轮廓就会[过亮](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_10.pdf#page=22)。

[可分离的 Smith 近似](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_10.pdf#page=23)把沿光源方向能被照到、沿观察方向能被看到这两件事分别估计，再相乘。对于各向同性 GGX，令 $\mu$ 是宏观法线与一个方向的夹角余弦，在可见的朝向上有

$$
\begin{aligned}
G_1(\mu)&=\frac{2\mu}
{\mu+\sqrt{\alpha^2+(1-\alpha^2)\mu^2}},\\
G&\approx G_1(\mu_i)G_1(\mu_o).
\end{aligned}
$$

从正上方看，$G_1(1)=1$。保持 $\alpha>0$ 逐渐贴近表面，$G_1$ 随 $\mu$ 一起趋近零。光源和观察者若几乎在同一方向，一座山峰很可能同时挡住两段路径，两者并不独立。[考虑高度相关性的模型](https://www.pbr-book.org/4ed/Reflection_Models/Roughness_Using_Microfacet_Theory)会改变合并它们的方式。

### 多次散射与白炉测试

$G$ 把反射后又撞到别的微表面的路径从单次反射中扣掉了。可是光并没有消失。假设 $F=1$，每块微表面都完全反射，光还可以继续在微表面之间反弹，最后从别的方向离开。

用 $\mu=\cos\theta$ 表示方向与宏观法线夹角的余弦。固定入射方向，将单次反射 BRDF 对整个出射半球积分，得到能一次离开的比例

$$
E(\mu_i)=\int_{\Omega^+}
f_{\rm ss}(\mathbf i,\mathbf o)\,\mu_o\,\mathrm d\omega_o.
$$

可以把一个完全反射、没有吸收的球放进各个方向都一样亮的白色环境里。无论朝哪里看，球面都该和背景一样亮。这就是白炉测试。只要算出来的球比背景暗，就有一部分能量没算进去。这里缺失的比例是 $1-E(\mu_i)$，表面越粗糙，通常越明显。

这一项其实在第 5 讲就算过了。把 [BRDF 查找表](#brdf-积分查找表)里的 $F_0$ 设为 1，读出来的 $A+B$ 是对**入射**半球的积分。若两处的法线分布、几何项和粗糙度约定相同，利用互易性交换入射和出射，就得到了这里的 $E(\mu)$。

#### Kulla–Conty 补偿

补偿项既要补回 $1-E(\mu_i)$ 的能量，也要满足互易性。先用对称的 $[1-E(\mu_i)][1-E(\mu_o)]$，再求归一化系数。记 $E_{\rm avg}$ 为 $E$ 对整个半球的余弦加权平均。方位角积一圈给出 $2\pi$，令 $\mu=\cos\theta$ 吸收面积元中的 $\sin\theta$，最后除以投影面积 $\pi$，得到

$$
E_{\rm avg}=2\int_0^1 E(\mu)\,\mu\,\mathrm d\mu.
$$

由于 $\int_{\Omega^+}[1-E(\mu_o)]\mu_o\,\mathrm d\omega_o=\pi(1-E_{\rm avg})$，补偿项为

$$
f_{\rm ms}=
\frac{[1-E(\mu_i)][1-E(\mu_o)]}
{\pi(1-E_{\rm avg})}.
$$

乘上 $\mu_o$ 再积分，分母恰好约掉，只剩 $1-E(\mu_i)$。若所有方向的 $E$ 都等于 1，单次反射已经守恒，补偿项直接取零。

例如某个方向的 $E=0.7$，补偿项应该向整个出射半球分配余下的 0.3。若直接加一个反照率为 0.3 的漫反射项，换到 $E=0.9$ 的方向，总和就成了 1.2。补偿量必须随方向变。$E$ 需要按方向余弦和粗糙度查二维表，$E_{\rm avg}$ 只需按粗糙度查一维表。

![不同粗糙度的无吸收材质在补偿多次反射之前和之后的结果](/images/games202/10-microfacet/p29-furnace.png)
*上排只算单次反射，越粗糙越暗。下排补回多次散射，右侧粗糙表面的变化最明显。 [第 10 讲 · p.29](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_10.pdf#page=29)*

### 有吸收时的多次散射补偿

假设一种金属对红光的反射率较高，对蓝光较低。经过多次反射，留下来的蓝光比例会进一步降低。若把缺失的能量全按白色补回去，亮度提高了，颜色却会发灰。

沿用课上的近似，记 $\mu$ 为入射方向与微表面法线夹角的余弦，先对菲涅尔反射率取加权平均。

$$
F_{\rm avg}=2\int_0^1 F(\mu)\,\mu\,\mathrm d\mu.
$$

这里的 $\mu$ 量的是光线相对**小镜面**的方向。上面的 $E(\mu_i)$ 用的却是相对整块表面的角度。把两种余弦分清楚，再将 Schlick 公式 $F=F_0+(1-F_0)(1-\mu)^5$ 代入。令 $u=1-\mu$，角度变化那部分只剩一个常数。

$$
\begin{aligned}
2\int_0^1(u^5-u^6)\,\mathrm du
&=\frac{2}{6}-\frac{2}{7}=\frac1{21}\\
F_{\rm avg}&=F_0+\frac{1-F_0}{21}
\end{aligned}
$$

例如 $F_0=0.04$ 时，平均反射率约为 0.086。正面看只反射 4%，斜着照来时反射得更多。若用常数 0.04 代表所有入射方向，连第一次反射留下多少能量都会低估。

#### 从第几次反射开始求和？

每轮碰撞后，约有 $F_{\rm avg}E_{\rm avg}$ 的能量离开表面，$F_{\rm avg}(1-E_{\rm avg})$ 留在微表面之间，其余被吸收。下一轮只能从留下的那部分继续反射。把每轮离开的能量按等比级数相加，就得到课上用于修正 $f_{\rm ms}$ 的颜色系数

$$
C=\frac{F_{\rm avg}E_{\rm avg}}
{1-F_{\rm avg}(1-E_{\rm avg})}.
$$

分别对 RGB 三个通道计算，补回来的光就带有材质的颜色。令 $F_{\rm avg}=1$，只要 $E_{\rm avg}>0$，就有 $C=1$，回到无吸收的情形。

只算一个通道，取 $F_{\rm avg}=0.8$、$E_{\rm avg}=0.75$。按这个近似，第一次碰撞后有 0.6 离开、0.2 留下、0.2 被吸收。从留下的 0.2 里，下一轮又有 $0.2\times0.6=0.12$ 离开。继续下去，$0.6+0.12+0.024+\cdots=0.75$，和上式一致。

有些资料的分子会多一个 $F_{\rm avg}$。[作者在报告附录中](https://fpsunflower.github.io/ckulla/data/s2017_pbs_imageworks_slides_v2.pdf#page=138)把求和起点改到了第二次反射，并重新归一化。因为能一次离开的光已经计入 $f_{\rm ss}$，参与多次散射的光至少要经历两次反射。修订后的分子为 $F_{\rm avg}^2 E_{\rm avg}$，分母不变。

从刚才的数字也能看出归一化的来历。无吸收时，平均有 $1-0.75=0.25$ 的能量需要多次碰撞才能离开。加入吸收后，把一次就离开的 0.6 拿掉，剩下 $0.12+0.024+\cdots=0.15$。两者相除得到 $0.15/0.25=0.6$。这才是多次散射部分相对无吸收时保留的比例。

修订后的颜色系数乘在补偿项上。若该方向的无色单次反射比例是 0.7，待分配的份额为 0.3，这一通道真正补回的是 $0.6\times0.3=0.18$。颜色系数 0.6 和补回的能量 0.18 是两个不同的量。

白炉测试可以检验反射的总量，却分不清这些能量是均匀分布还是集中在镜面方向。想看 Kulla–Conty 近似出来的高光形状是否合适，得换成有明确方向的小光源，比较峰值、宽度和长尾。

[组合多个 BRDF](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_10.pdf#page=33) 时也要检查能量。给完全反射的镜面再叠一层白色漫反射，镜面已经把入射能量全反出去了，添加漫反射后，反射率之和就会超过 1。

## 第 11 讲 · 实时高质量着色（二）Disney BRDF、LTC 与风格化渲染

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_11.pdf)

### Disney Principled BRDF

上一讲写微表面 BRDF，关心 $D,F,G$ 各代表什么。给一个球做材质时，比较自然的要求却是让表面更粗糙、让高光偏红，或者给底漆再加一层清漆。Disney 把这些外观变化变成了一组可调参数。

![Disney 材质球逐行展示不同参数从零到一的外观变化](/images/games202/11-shading/p15-parameters.png)
*每一行只改变一个参数。比较 roughness 和 metallic 两行，前者改变高光的分布，后者还会改变反射颜色和漫反射比例。 [第 11 讲 · p.15](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_11.pdf#page=15)*

[Disney 设计这组参数时](https://www.disneyanimation.com/publications/physically-based-shading-at-disney/)先比较实测材料，挑出容易辨认的外观差异。按[课件里的几条原则](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_11.pdf#page=14)，参数尽量少，名称直观，常用范围映射到 $[0,1]$。比如 `subsurface` 调节接近次表面散射的外观，数值不能直接换算成光在材质里传播的距离。

| 参数 | 主要控制的外观 |
| --- | --- |
| baseColor、metallic | 基础颜色，以及从非金属到金属时漫反射和镜面反射的分配 |
| roughness、anisotropic | 高光的宽度，以及沿两个切线方向拉伸的程度 |
| specular、specularTint | 非金属正入射反射的强度和着色 |
| subsurface | 漫反射中接近次表面散射的柔和外观 |
| sheen、sheenTint | 布料在掠射方向的柔光及其颜色 |
| clearcoat、clearcoatGloss | 表面额外一层清漆的强度和高光锐度 |

#### 基础色、金属度与正入射反射率

看 [Disney 的原始实现](https://github.com/wdas/brdf/blob/main/src/brdfs/disney.brdf)，暂时关闭高光染色和清漆层。记线性基础色为 $c$，金属度为 $m$，非金属高光参数为 $s$，主反射的正入射颜色为

$$
F_0=(1-m)\,(0.08s)\,\mathbf 1+m\,c.
$$

这里 $\mathbf 1$ 是三个通道都为 1 的白色。取 $s=0.5$、$c=(0.8,0.05,0.02)$，试着只改变 $m$。

| 金属度 | 主反射的 $F_0$ | 漫反射部分的权重 $1-m$ |
| --- | --- | --- |
| 0 | $(0.04,0.04,0.04)$ | 1 |
| 0.5 | $(0.42,0.045,0.03)$ | 0.5 |
| 1 | $(0.8,0.05,0.02)$ | 0 |

同样设成红色，白光下的塑料球红在漫反射部分，高光接近白色。换成金属，漫反射权重变成 0，镜面反射本身带上了红色。这里 `specular` 的默认值 0.5 对应非金属正入射约 4% 的反射率，正好接上上一讲的玻璃例子。

金属度的中间值可以表示一个纹素同时覆盖漆面和掉漆处露出的金属。反过来从照片估计材质就没这么直接。高光暗可能是光源变暗、粗糙度增大，也可能是 $F_0$ 变小，只凭一张图往往很难区分。

#### 各向异性与清漆层

原版模型的主高光采用 GTR2，也就是 GGX。增加各向异性时，沿切线和副切线使用不同的粗糙度，圆形的高光会被拉长。转动拉丝方向，即使宏观法线不变，高光的长轴也会跟着转。

清漆层另用 GTR1 分布，有独立的强度和光泽度。粗糙的底漆上再加一层光滑清漆，就能同时看到宽阔的底层反射和一小块锐利的亮斑。只有一个粗糙度参数时，缩小亮斑的同时也会失去底层的宽高光。

### 多边形面光源与 LTC

矩形灯照在光泽表面上，灯的每个位置都有不同的入射方向。固定观察方向，记多边形光源在单位球面上覆盖的区域为 $P$，把 $f_r\cos\theta_i$ 合并成方向函数 $K$。若光源亮度均匀且暂不考虑遮挡，

$$
L_o=L_e\int_P K(\omega_i)\,\mathrm d\omega_i.
$$

余弦分布在球面多边形上的积分有解析解。高光却可能很窄，偏离法线，甚至沿一个方向拉长。[Linearly Transformed Cosines](https://eheitzresearch.wordpress.com/415-2/)（LTC）用线性变换后的余弦分布去拟合这个高光形状。

![球面上倾斜的反射分布和多边形光源一起经过逆变换](/images/games202/11-shading/p08-ltc.png)
*左图的高光倾斜且狭长。逆变换把它还原为右图的标准余弦分布，同时改变了光源覆盖的区域。 [第 11 讲 · p.8](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_11.pdf#page=8)*

预计算时，按粗糙度和观察角度拟合变换矩阵 $M$ 与幅值 $a$。着色时，对光源顶点相对于着色点的方向做逆变换并归一化。

$$
\omega'=\frac{M^{-1}\omega}{\|M^{-1}\omega\|}.
$$

这里的方向要先转到拟合矩阵使用的局部坐标系。取 $z$ 轴沿表面法线，$x$ 轴指向观察方向在切平面上的投影，$y$ 轴补成正交基。正对表面观察时投影为零，对各向同性材质可以任选一条切线。若直接用世界坐标套同一张表，旋转物体时高光的拉伸方向就会出错。

#### 逆变换光源边界

这里最容易把矩阵用反。假设 $M$ 只把 $x$ 分量放大两倍，拟合出来的分布就沿 $x$ 拉长了。要问这个分布有多少落在矩形灯里，可以把矩形四个顶点的 $x$ 分量各缩小一半，归一化回原来的球面，再对标准分布求积分。

为什么只变换顶点就够了？光源的一条直边和着色点确定一个平面。以着色点为原点，平面与单位球的交线是一条大圆，边投影成圆上的一段弧。可逆线性变换后平面仍过原点，重新归一化后边依然是大圆弧，两端点就确定了变换后的边。

LTC 分布的定义已经计入了变换前后立体角的变化。把光源边界变换到 $P'$ 后，便可以对标准余弦分布积分。

$$
L_o\approx L_e\,a
\int_{P'}\frac{\max(0,\omega'_z)}{\pi}\,\mathrm d\omega'.
$$

将多边形裁到上半球后，可以沿边求和完成余弦积分。这里的主要近似来自用 LTC 拟合原来的 $K$。对拟合好的分布，换元和多边形积分本身都可以精确完成。若光源有一部分被挡住，还要另外求出可见范围。

#### 边界积分与投影面积

标准余弦积分等于球面区域在切平面上的投影面积除以 $\pi$。记裁剪后相邻的两个单位方向为 $\mathbf u_j,\mathbf u_{j+1}$，夹角为 $\gamma_j$，大圆所在平面的单位法向为

$$
\mathbf b_j=
\frac{\mathbf u_j\times\mathbf u_{j+1}}
{\|\mathbf u_j\times\mathbf u_{j+1}\|}.
$$

可以从一小段弧看出角度是怎样进入公式的。沿单位球面上的边走过弧长 $\mathrm ds$。把弧两端的向量 $\mathbf u,\mathbf u+\mathrm d\mathbf u$ 同原点连起来，得到一个很小的三角形。它投影到 $xy$ 平面上的有向面积是

$$
\mathrm dA_z=\tfrac12
(\mathbf u\times\mathrm d\mathbf u)_z
$$

沿大圆走，切向位移始终与半径垂直，叉积的长度就是 $\mathrm ds$，方向始终是同一根 $\mathbf b_j$。从这条边的起点走到终点，单位球上的弧长恰好是用弧度表示的 $\gamma_j$。因此整条边的贡献是 $\gamma_j(\mathbf b_j)_z/2$。投影后某个小三角形若绕向相反，它的面积就要抵消掉，不能把每一项都取绝对值。

从 $+z$ 看去按逆时针绕一圈，[把各边相加](https://github.com/selfshadow/ltc_code)再除以 $\pi$，就得到

$$
\int_{P'}\frac{\max(0,\omega'_z)}{\pi}\,\mathrm d\omega'=\frac{1}{2\pi}\sum_j\gamma_j(\mathbf b_j)_z.
$$

相邻顶点重合时弧长为零，可以跳过。若光源跨过地平线，裁剪会产生新顶点，不能直接删掉下半球的角。

拿单位球第一卦限试一下。以 $+x,+y,+z$ 三个方向为顶点，三条弧都是 $\pi/2$。只有 $+x$ 到 $+y$ 的那条边有朝上的法向，投影面积为 $\pi/4$。归一化后是 $1/4$，与俯视时看到的四分之一圆盘一致。

可以用一个特例检查余弦分布的归一化。令 $M$ 为单位矩阵，$a=1$，标准分布取 $\max(0,\cos\theta)/\pi$。若光源恰好覆盖整个上半球，标准分布的积分就是 1，结果应为 $L_e$。若只覆盖绕法线对称划开的左半边，结果就是 $L_e/2$。

### 非真实感渲染（NPR）

非真实感渲染常把轮廓、明暗和笔触分别处理。只看法线和深度，能找到折痕和剪影，却会漏掉材质上的图案。只看颜色又容易把投下来的阴影也勾了边。

#### 轮廓线

按[课件里的分类](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_11.pdf#page=27)，可以从网格连接关系、相邻三角形属性和相机位置判断一条边是否该描线。

- 边界边只连接一个三角形。
- 折痕两侧的面法线夹角很大。
- 材质边两侧的材质编号不同。
- 剪影边的一侧朝向相机，另一侧背向相机。

相机一动，前三类边还在网格原来的位置，剪影边却可能换成别的边。画线之前仍需判断它有没有被别的表面挡住。

| 方法 | 能画出的线 | 局限 |
| --- | --- | --- |
| 法线与视线点乘 | 将 $\mathbf n\cdot\mathbf v$ 接近 0 的区域压暗 | 线宽会随曲率变化，平面上的材质边界没有响应 |
| 扩张背面 | 先画正面，再把沿法线外扩的背面画成描边色 | 主要得到外轮廓，内部折痕可能缺失 |
| 屏幕空间边缘检测 | 用 Sobel 等算子检测颜色、深度或法线跳变 | 检测到的线取决于选了哪一张缓冲 |

例如一面墙上画了一条黑线，颜色图能检测到这条线，深度和法线却几乎不变。换成两块同色的板拼成直角，转折处的深度连续，法线会突然改变。选用哪张缓冲，决定了哪些线会被画出来。

![角色的法线图、灰度缓冲和边缘检测得到的轮廓线](/images/games202/11-shading/p31-outlines.png)
*相同深度的两个面仍可能有不同法线。把法线变化也纳入检测，可以找回一部分内部线条。 [第 11 讲 · p.31](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_11.pdf#page=31)*

[图像空间的 Sobel 算子](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_11.pdf#page=30)用中心两侧的加权差估计梯度。比如从左到右灰度由 0 跳到 1，窗口左列全是 0，右列全是 1，横向差的绝对值就是 $1+2+1=4$。若边缘转过 $90^\circ$，响应就转到另一个方向。把两个方向的梯度合成长度，再设阈值决定在哪儿画线。深度和法线的数值尺度差很多，通常分别确定阈值，再合并得到轮廓。

#### 明暗分级

![三个球分别展示连续明暗和分级后的明暗色块](/images/games202/11-shading/p32-blocks.png)
*把漫反射分成亮面和暗面，再单独给高光设阈值，就能控制每种色块的形状。 [第 11 讲 · p.32](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_11.pdf#page=32)*

例如一件深红外套和一件浅黄外套都受到了强度为 0.6 的光。若在光照强度 0.5 处分级，两件衣服同时进入亮部。若在最终颜色上设阈值，深红布料本身就暗，可能整件被压进暗部。还可以像[课件中的分项处理](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_11.pdf#page=34)一样，让漫反射只保留两档，高光保留连续渐变，金属扣和布料就不会显得像同一种材料。

#### 排线与 Tonal Art Maps

素描用笔触疏密表示明暗。假设一条线原来有两个像素宽，把相机移远四倍，沿用同一张纹理，线宽就只剩半个像素。若只想让衣服在画面中变小，同时保持笔迹清楚，就要换成笔画更少、每一笔仍然够宽的图。

把 Tonal Art Maps（TAM）的[排线纹理](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_11.pdf#page=36)想成一张二维表。横着换明暗档位，笔画逐渐增加，先前已有的笔画尽量不动。竖着换分辨率，减少过密的笔画，让剩下的线仍然看得清。只靠普通 Mipmap 缩小一张黑白线稿，线条最终会混成一片灰。[Real-Time Hatching](https://hhoppe.com/proj/hatching/)在不同尺度上都安排了可辨认的笔画，目的就是让明暗和线宽可以分别控制。

[课件末尾的布料](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_11.pdf#page=39)还有一点很有意思。只按法线与光线夹角分级，法线相同的两块布会一起进入亮部。若先根据纤维方向算反射，再把强度分成两档，同一条衣袖在褶皱两侧就可能显出不同走向的亮带。最后只画两种颜色，仍然值得先把材质算出来。

## 第 12 讲 · 实时光线追踪（一）重投影与时间累积

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_12.pdf)

### 路径采样与 1 SPP

光栅化可以先找到相机看见的第一个点 $p$。从 $p$ 向光源发一条阴影射线，判断直接光是否可见。再从 $p$ 采样一个反射方向，追踪到 $q$，在 $q$ 处向光源发射阴影射线，就能估计一条间接光路径的贡献。

算下来，1 SPP（每像素一个样本）在这个例子里已经发了三条射线。SPP 数的是对像素亮度的随机估计次数，一次估计可以包含多次求交。

![每像素一条采样路径时，窗边的室内场景呈现大量明暗噪点](/images/games202/12-ray-tracing/p22-one-spp.png)
*同一块墙上出现了亮度相差很大的样本，暗部尤其难辨认。 [第 12 讲 · p.22](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_12.pdf#page=22)*

![相同室内场景经过时空降噪后的结果](/images/games202/12-ray-tracing/p23-denoised.png)
*把历史帧和邻近像素提供的样本利用起来，可以在低采样率下恢复连续的光照。 [第 12 讲 · p.23](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_12.pdf#page=23)*

[RTX](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_12.pdf#page=8) 一类的硬件能够加快实时光线追踪。比如[Turing 架构的 RT Core](https://developer.nvidia.com/blog/nvidia-turing-architecture-in-depth/) 加速了层次包围盒（BVH）遍历和射线与三角形求交。下一条射线往哪里发、材质如何着色仍由着色器决定。

按[这条混合管线](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_12.pdf#page=12)，若每个像素都追踪这三段光线，$1920\times1080$ 一帧就有约 622 万条射线。每秒 60 帧约为 3.73 亿条，换到 4K 就接近 15 亿条。这里还没算材质求值、贴图读取和场景加速结构的更新。

即使求交很快，光照积分的方差也不会自动减小。假如一个像素有 10% 的概率采到亮窗，命中时贡献为 10，否则为 0。均值是 1，一次采样的方差却有 $0.1\times10^2-1^2=9$。独立采 8 次，一次也没遇到亮窗的概率还有 $0.9^8\approx43\%$。[课件给降噪器的时间目标](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_12.pdf#page=15)只有每帧约 2 ms，可以利用的还有前几帧和邻近像素已经找到的样本。

### 重投影

混合连续两帧时应该平均哪两个像素？相机平移，屏幕中心可能从墙面移到了窗户。相机不动，椅子也可能自己挪了位置。要混合的是同一表面点前后两帧的采样结果。

![前后两帧中同一方块表面上的蓝点位于不同的屏幕坐标](/images/games202/12-ray-tracing/p18-reprojection.png)
*从当前帧的点回到上一帧，两个屏幕位置之差给出了用于查找历史的运动向量。 [第 12 讲 · p.18](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_12.pdf#page=18)*

几何缓冲（G-buffer）提供深度、法线、反照率等属性。若已存世界坐标，可以直接取出当前位置。若只有屏幕坐标和深度，则先还原标准化设备坐标，再用投影和观察矩阵的逆变换回到世界空间。

假设深度缓冲的数值已经按使用的图形接口转换为 $z_{\rm ndc}$，像素中心也换算到标准化设备坐标 $(u,v)$。令 $P_t$ 是投影矩阵，$V_t$ 是观察矩阵，列向量约定下有

$$
\begin{aligned}
q&=(u,v,z_{\rm ndc},1)^\mathsf T,\\
h&=V_t^{-1}P_t^{-1}q,\\
X_t&=h/h_w.
\end{aligned}
$$

最后除以齐次坐标的 $w$ 才得到世界点。这里的深度是投影后的量，不能直接用点到相机的欧氏距离代替。若深度缓冲和矩阵采用不同的深度范围，反算出的位置就会偏。

#### 相机运动与物体运动

对于刚体，设当前帧世界坐标为 $X_t$，前后两帧的模型矩阵为 $M_{t-1}$、$M_t$。先回到模型空间，再变换到上一帧。

$$
X_{t-1}=M_{t-1}M_t^{-1}X_t.
$$

最后用上一帧的观察、投影矩阵和视口变换得到屏幕位置 $x'$。这里约定运动向量指向过去，即 $\mathbf m_t(x)=x'-x$。查历史时用 $x+\mathbf m_t(x)$。静止物体可以省去模型空间这一步，但仍要考虑相机的运动。

例如椅背上的角点从横坐标 96 移到了 100，纵坐标没变。当前像素为 100，指向上一帧的运动向量就是 $96-100=-4$，查 $100+(-4)=96$。如果用的是从上一帧指向当前帧的位移 $+4$，在这个平移例子里就要用减法，否则会查到 104。还得看向量存在哪一帧的网格上。一般运动下，上一帧某处的位移取负，不能直接当成当前帧同一坐标的反向位移。

对于蒙皮角色，肘部弯曲后，手背上的点和肩膀上的点未必遵循同一个刚体变换。渲染当前网格时，可以同时计算同一个顶点在上一帧骨骼姿态下的位置，再投到上一帧的相机里。否则相机和人物中心都没移动，挥动的手却会被误认为静止。

#### 亚像素位置的历史采样

用整数坐标标记像素中心。若上一帧的位置是 $(96.25,40.5)$，双线性采样会从相邻四个像素取历史。左上、右上、左下、右下的权重依次为 $0.375,0.125,0.375,0.125$。假设左边两格在椅背上，右边两格属于后面的白墙，直接插值会把 25% 的白墙混进椅子。

可以先对四份历史逐一检查位置、深度和法线，再对通过的权重重新归一化。上例中只剩左边两格，各占一半。若全部失败，这一帧就只能为椅子重新积累历史。

### 时间累积

记当前帧用于累积的颜色估计为 $\bar C_t$，上一帧累积的结果为 $C_{t-1}$。在像素 $x$ 处，把重投影得到的历史颜色简记为 $H$。当历史有效时，

$$
\begin{aligned}
H&=C_{t-1}(x'),\\
C_t(x)&=\alpha\bar C_t(x)+(1-\alpha)H.
\end{aligned}
$$

取 $\alpha=0.1$，当前帧和前几帧的权重依次为 $0.1,0.09,0.081,\ldots$。若照明突然改变，经过 10 帧，变化前的颜色仍占 $0.9^{10}\approx35\%$。

若取 $\alpha=1/N$，其中 $N$ 是包括当前帧在内的连续可用样本数，递推式就变成算术平均。到第 100 帧时新样本只占 1%，此时才打开台灯，接下来很长时间桌面都亮不起来。

一个折中是让样本少的时候按 $1/N$ 平均，之后给新样本保留最小权重。例如 $\alpha=\max(1/N,0.1)$，前 10 帧快速建立历史，此后沿用固定权重。某个点刚从遮挡后露出来，它自己的 $N$ 要从 1 重新开始，不能采用整个程序已经运行的帧数。

固定取 $\alpha=0.1$，是不是等价于平均最近 10 帧？假设场景静止，重投影完全准确，每帧估计相互独立，方差都是 $\sigma^2$。累积足够久后，输出方差记为 $s^2$。各项对方差的贡献要乘权重的平方。

$$
\begin{aligned}
s^2&=\alpha^2\sigma^2+(1-\alpha)^2s^2,\\
s^2&=\frac{\alpha}{2-\alpha}\sigma^2.
\end{aligned}
$$

$\alpha=0.1$ 时得到 $s^2=\sigma^2/19$，相当于把 19 个独立样本等权平均。减小 $\alpha$ 可以继续压低方差，代价是旧颜色退得更慢。运动或光照变化打破了上面的假设，此时沿用历史反而会留下残影。

### 历史样本的有效性

相机后退露出新的画面，或前景移开露出背景时，当前点在上一帧可能不可见。即使 $x'$ 还在屏幕范围内，那里存的也可能是当时挡在前面的物体。

把上一帧的预测位置 $X_{t-1}$ 投影后，同时得到坐标 $x'$ 和预测深度。若预测的墙面深度是 8，上一帧在 $x'$ 处存的却是深度 3 的椅子，历史颜色就属于椅子。**这两个深度都要用上一帧的相机来计算。** 还可以配合法线和物体编号判断。对应失败时丢弃历史，暂时用更强的空间滤波抑制噪声。

![光源移动时，栅栏影子在地面上产生滞后和脱离](/images/games202/12-ray-tracing/p33-lag.png)
*左侧为参考阴影，右侧沿用地面的运动向量。地面没有动，影子却在移动。 [第 12 讲 · p.33](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_12.pdf#page=33)*

图中同一块地面突然进入阴影，几何对应完全正确，颜色却过期了。前后两帧地面的深度和法线都没变，单靠几何属性发现不了问题。

假设灯刚刚关掉，墙面上一点的历史亮度为 1，当前样本的亮度为 0.1，附近同一面墙的亮度在 $[0.06,0.14]$ 之间。比较[课件里的几种调整思路](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_12.pdf#page=31)。

| 做法 | 这一帧算出的亮度 |
| --- | ---: |
| 沿用九成历史 | $0.1\times0.1+0.9\times1=0.91$ |
| 新旧各取一半 | $0.5\times0.1+0.5\times1=0.55$ |
| 历史先限制到 0.14，再沿用九成 | $0.01+0.9\times0.14=0.136$ |
| 丢弃历史 | $0.1$ |

调整权重决定旧值参与多少，限制历史范围则决定旧值最多有多亮。如果灯一直亮着，只是当前邻域的几条随机路径都错过了灯，硬把亮度限制在 0.14 又会抹掉正确的高光。复用同一组随机数比较两帧的贡献，可以减少采样变化对判断的干扰。

#### 阴影与倒影的运动向量

把一把椅子放在静止的镜子前，只移动椅子。镜框上每个点的运动向量都为零，倒影里的椅背却向右移动。对平面镜，可以先把椅背上的点关于镜面反射到镜子后方，再跟踪这个虚像在前后两帧的投影。它给出的是倒影的运动。

[课上提到的运动向量研究](https://sites.cs.ucsb.edu/~lingqi/publications/rtg2_ch25.pdf)分别考虑遮挡、阴影和光泽反射。同一个像素中，不同光照分量的运动可以不同。把[时间累积的失效情况](https://archibaldyw.github.io/2024/04/19/Games202-05-Real-time_Ray_Tracing/)放在一起看，更容易分辨问题出在哪一步。

| 改变什么 | 历史里出了什么问题 | 可以先检查什么 |
| --- | --- | --- |
| 平移相机看静止的墙 | 查错像素，纹理出现双影 | 重投影矩阵、运动向量的方向和单位 |
| 移开墙前的椅子 | 新露出的墙没有可用历史 | 上一帧的深度与表面标识，必要时丢弃历史 |
| 保持墙不动，移动灯 | 位置正确，亮度已经过时 | 当前邻域的亮度范围，降低旧样本的权重 |

### 时间降噪与 TAA

[时间抗锯齿（TAA）](https://research.nvidia.com/labs/rtr/publication/yang2020survey/)让相机投影每帧偏移不到一个像素，细栅栏的边缘就在不同帧覆盖不同的采样位置。把这些样本对齐后累积，可以估计一个像素内有多大比例被栅栏覆盖。时间降噪则可能一直采同一个表面点，每帧换一个反射方向，试图估计这个点的光照积分。

两者都要找到历史并验证它。若每次都在像素中心采同一个位置，漏掉的细线仍然会漏掉。若每次都沿完全相同的随机方向追踪，上一帧没找到的亮窗也不会自己出现。静止时画面没有继续收敛，除了检查混合权重，还要看新帧有没有提供新的样本。

## 第 13 讲 · 实时光线追踪（二）空间滤波、SVGF 与 RAE

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_13.pdf)

### 从高斯滤波到联合双边滤波

椅子移开后，刚露出的墙面没有历史样本，只能先用周围像素降噪。轮廓两侧的点在屏幕上只差一个像素，空间里可能隔着几米。同一块墙上的两个采样值又可能因为噪声而差别很大。得分清哪些差异值得保留。

对像素 $p$，把邻域 $N(p)$ 中的像素按权重平均，得到

$$
\hat C(p)=
\frac{\sum_{q\in N(p)}w(p,q)\,C(q)}
{\sum_{q\in N(p)}w(p,q)}.
$$

分母将权重归一化。[实现时](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_13.pdf#page=8)可以分别累加加权 RGB 和权重，最后再除。高斯核前与样本位置无关的常数会约掉。核里保留中心像素，令其权重为 1，分母自然不为零。若窗口靠近图像边缘，少读了几个邻居，输入一片纯色时亮度也应该保持不变。

高斯滤波根据像素间的距离分配权重，距离越近权重越大。物体轮廓两侧的像素也紧挨着，一起平均会让前景颜色渗到背景。双边滤波再乘上一个颜色相似度。记像素距离为 $d_s=\|p-q\|$，颜色距离为 $d_c=\|C(p)-C(q)\|$。

$$
\begin{aligned}
w_s&=\exp\left(-\frac{d_s^2}{2\sigma_s^2}\right),\\
w_c&=\exp\left(-\frac{d_c^2}{2\sigma_c^2}\right),\\
w(p,q)&=w_s\,w_c.
\end{aligned}
$$

$\sigma_s$ 控制空间范围，$\sigma_c$ 控制能容忍的颜色差。在 1 SPP 下，颜色差很大也可能只是采样噪声。联合双边滤波可以引入更可靠的几何信息，让深度、法线等属性参与决定权重，被平均的仍然是光照值。

![房间中的五个采样点分布在前后表面、转角和阴影两侧](/images/games202/13-denoising/p17-guides.png)
*A 和 B 的深度不同，B 和 C 的法线不同，D 和 E 的颜色不同。三种权重分别保护不同类型的边界。 [第 13 讲 · p.17](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_13.pdf#page=17)*

比如中心和左邻都在墙上，亮度为 0.4、0.6，右邻属于栏杆，亮度是 0。等权平均得到 0.33。若按几何把栏杆的权重压到 0，另外两点的权重相等，再归一化就得到 0.5。

假设同一块墙上相邻的两个像素，单帧样本分别是 0.2 和 0.8。若取 $\sigma_c=0.1$，仅颜色项就给出 $e^{-18}$，两个样本几乎不能互相帮助。把其中一个恰好采到亮窗的样本孤立起来，噪点就留在了原地。若已有几十帧稳定的历史，两点仍然差这么多，这条分界更可能是真的。

[联合滤波](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_13.pdf#page=16)里位置差有长度单位，法线更适合看夹角。场景单位从米换成厘米，深度阈值也要跟着放大一百倍，法线点积的阈值却无需变化。权重相乘后，任何一项接近零都会让这个邻居的贡献很小。

### 可分离滤波与 À-trous

标准二维高斯核可以分解为 $G(x,y)=G_x(x)G_y(y)$。先横向滤波，再纵向滤波，每个像素的采样数从 $N^2$ 降为 $2N$。联合双边滤波的权重还依赖两点之间的属性差，一般无法这样精确分离。

取一维核 $(1,2,1)/4$，先横后竖，中心像素的权重是 $2/4\times2/4=1/4$，对角邻居是 $1/4\times1/4=1/16$。九个乘积排起来就是对应的二维核。

联合双边滤波若要判断左上角能否影响中心，应该比较这两个点的属性。拆成两遍后却要先经过正上方的中间像素。假如左上角和中心同在白墙上，中间恰好有根栏杆，两次比较都会失败。[两遍结果与二维结果](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_13.pdf#page=22)就可能相差很大。

另一种做法是固定核的大小，逐轮拉开采样点间距。À-trous 小波滤波每一轮都读上一轮的输出，用相同的 $5\times5$ 模板，采样间距依次为 $1,2,4,8,\ldots$ 个像素。

![三轮滤波的采样间距逐层加倍，下一轮复用上一轮已经滤过的结果](/images/games202/13-denoising/p23-atrous.png)
*每次只读固定数量的邻居。前一轮已经汇集局部信息，下一轮可以跨得更远。 [第 13 讲 · p.23](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_13.pdf#page=23)*

每轮模板向左右各伸出两个采样间距。三轮之后，水平方向最多能向两侧各延伸 $2(1+2+4)=14$ 个像素，竖直方向也一样。平均到每个输出像素，三轮共读 $3\times25=75$ 个样本，原图上能影响它的范围却达到 $29\times29$。这依赖于每一轮都读取上一轮的结果。直接在原图上以间距 4 采一次，中间的大部分像素就被跳过了。

[从频率上看](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_13.pdf#page=24)，前一轮已经压低了一部分高频，下一轮拉开间隔时，需要处理的主要是更缓慢的变化。而且每轮仍在所有像素上输出结果，图像分辨率保持不变。这和构建每层尺寸减半的 Mipmap 有区别。遇到很细的栅栏或深度突变，前一轮的保边权重可能保留了高频，稀疏采样仍有可能跨到边界另一侧。

### 异常值与历史颜色限制

某条路径恰好击中很亮的光源，贡献可能远高于邻域。直接滤波会把一个亮点扩散成一片亮斑。可以在局部窗口里估计均值 $\mu$ 和标准差 $\sigma$，把超出范围的样本移到最近的边界。

$$
C'=\operatorname{clamp}(C,\mu-k\sigma,\mu+k\sigma).
$$

为什么[课件先限制异常值，再做大范围滤波](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_13.pdf#page=28)？取一个 $7\times7$ 的窗口，48 个值为 1，一个值为 50。均值是 2，标准差约为 6.93。取 $k=2$，这个亮点会被压到约 15.86。若先把 49 个像素平均成一片亮度为 2 的区域，再找离群点，原先异常的那一次采样已经很难辨认。

压到边界还保留了一部分亮点的贡献，直接清零会在原处留下暗点。两种做法都会改变期望。若这个亮点真的来自罕见但能量很高的光路，画面会比正确结果暗一些。

[上一讲限制历史颜色](#历史样本的有效性)也能用这个公式。区别在于 $\mu,\sigma$ 来自当前帧，$C$ 来自重投影后的历史。沿用关灯的例子，若当前邻域 $\mu=0.1,\sigma=0.02$，取 $k=2$，正好得到 $[0.06,0.14]$。$k$ 偏小会压暗真实高光，偏大又容易留下旧灯光的残影。

### SVGF 与方差估计

一块黑白棋盘上恰好有一半落在阴影里。滤波时最好别动棋盘花纹，又得分清哪里是阴影边界。对漫反射表面，颜色可以写成 $C=\rho E/\pi$。相邻两格的反照率 $\rho$ 不同，辐照度 $E$ 却很可能接近。

[Spatiotemporal Variance-Guided Filtering](https://cg.ivd.kit.edu/publications/2017/svgf/svgf_preprint.pdf)（SVGF）把可见表面的反照率分离出来，分别对直接光和间接光降噪，最后再乘回反照率。这样相邻格子能共享对光照的估计，棋盘花纹仍由原纹理决定。

设两格的反照率为 0.2 和 0.8，收到的 $E/\pi$ 都是 0.5，对应的颜色就是 0.1 和 0.4。直接把颜色平均，两格都变成 0.25。先除去各自的反照率，两格都给出 0.5。此时怎么平均都一样，最后各自乘回反照率，边界还在。这个例子假设反照率非零，接近纯黑时直接相除会放大误差。

#### 时间方差与空间方差

类似第 4 讲计算深度方差的做法，重投影后分别累积亮度 $Y$ 和 $Y^2$。记这两项的加权平均为 $m_1,m_2$，用 $m_2-m_1^2$ 估计方差。只有一个样本时，$Y^2-Y^2$ 永远是零。这时根本没有第二次观测可以比较，不能据此认定光照很稳定。

因此[原论文第 5 页](https://cg.ivd.kit.edu/publications/2017/svgf/svgf_preprint.pdf#page=5)在遮挡解除后、可用历史少于 4 帧时，先在 $7\times7$ 的邻域里用深度和法线引导双边滤波，借相近表面的样本估方差。历史充分后，再以时间统计为主。进入亮度权重之前，还会用小范围高斯核平滑方差，免得孤立的噪声突然改变滤波强度。

#### À-trous 的保边权重

![同一画面由左至右展示低采样输入、重建图像和局部细节](/images/games202/13-denoising/p06-svgf.png)
*暗部噪声和窗边的高频细节同时存在。控制哪些样本可以混合，比单纯扩大窗口更重要。 [第 14 讲 · p.6](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=6)*

- **深度**。地面向远处倾斜，同一平面上的两点也会有明显深度差。用局部深度梯度估计沿切平面应有的变化，可以减轻误判。
- **法线**。常用 $\max(0,\mathbf n_p\cdot\mathbf n_q)^s$ 控制跨面的权重。宏观法线能反映表面转折，避免把法线贴图的每一道纹理都当成几何边界。
- **亮度**。用局部标准差衡量亮度差有多显著。在方差大的区域，同样的差别很可能来自噪声，可以多做平均。在方差小的区域，这个差别更可能是一条需要保留的边缘。

看[第 14 讲的深度权重](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=7)。记 $z$ 为深度，$\Delta p=q-p$ 为屏幕位移。局部梯度给出预计的深度变化 $\nabla z(p)\cdot\Delta p$。把它用于调节容许的深度差，可以写成

$$
w_z=\exp\left(
-\frac{|z(p)-z(q)|}
{\sigma_z|\nabla z(p)\cdot\Delta p|+\epsilon}
\right).
$$

假设斜坡每向右一个像素，深度就增加 2 cm。向右走 5 个像素，深度差 10 cm 很正常。沿着等深线走 5 个像素，出现同样的差距就值得怀疑。后一种情况的分母很小，权重也更小。$\epsilon$ 用来处理预测变化恰好为零的情形。

亮度权重也有类似的尺度问题。方差为 0.01 时，亮度差 0.1 刚好是一个标准差。方差降到 0.0001，同样的差别就达到十个标准差，继续平均很容易抹去边缘。

#### 多轮滤波中的方差传递

把这一轮的空间核与深度、法线、亮度权重相乘，归一化后记成 $a_q$。若暂时把权重视为固定，并近似认为邻居的噪声互不相关，就可以用[论文里的方差传递公式](https://cg.ivd.kit.edu/publications/2017/svgf/svgf_preprint.pdf#page=5)。

$$
\begin{aligned}
Y'&=\sum_q a_qY_q\\
\operatorname{Var}(Y')&\approx\sum_q a_q^2\operatorname{Var}(Y_q)
\end{aligned}
$$

差别在于第二行的权重要**平方**。例如三个样本方差都为 0.01，权重是 $(1/4,1/2,1/4)$，输出方差约为 $0.01\times 3/8=0.00375$。若像平均颜色那样把方差平均一次，得到的仍是 0.01，下一轮会把已经比较干净的区域继续当成强噪声区。

前面平滑方差用的小高斯核只为计算当前亮度权重服务。传给下一轮的是按平方权重估计的方差。多轮滤波会让邻近像素共享样本，实际误差存在相关性，这个估计也要当作近似来看。

原论文把第一轮小波滤波的结果留给下一帧做时间累积。若每次都把最后一轮的大范围平滑结果送回去，同一片细节会被反复模糊。

### 循环降噪自编码器（RAE）

SVGF 显式保存亮度统计量和滤波结果。RAE 用循环网络把跨帧信息存进特征里。输入是带噪颜色和 G-buffer，编码器汇集较大范围的上下文，解码器逐级恢复空间分辨率。图中有两种连接很容易看混，一种在本帧内传递细节，另一种把信息留给下一帧。

把一个循环块简写成 $h_t=F(x_t,h_{t-1})$。$x_t$ 是这一帧到达该层的特征，$h_{t-1}$ 是上一次保留的状态。把同样一张带噪的图放在一段连续视频的中间，或者作为第一帧单独送入，输出可能不同，差异就来自这份状态。

![降噪自编码器中的多尺度编码、循环连接和解码结构](/images/games202/13-denoising/p14-recurrent.png)
*长虚线把本帧编码器的细节送到对应尺度的解码层。下方的弯箭头把这一帧的状态留给下一帧。 [第 14 讲 · p.14](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=14)*

#### 帧间变化与时间损失

[RAE 的训练目标](https://cseweb.ucsd.edu/~viscomp/classes/cse274/fa18/papers/a98-alla_chaitanya.pdf#page=6)除了逐像素比较预测和参考结果，还会比较高频细节，以及相邻帧之间的变化。前者希望边缘落在正确的位置，后者希望视频里该动的东西能动，静止的地方不要忽明忽暗。

假设参考序列中某一点连续两帧都是 0.5。模型甲输出 0.45、0.55，模型乙输出 0.45、0.45。单看每一帧，两者的绝对误差都是 0.05。比较帧间差，甲凭空产生了 0.1 的变化，乙没有。反过来，灯真的亮起时，参考序列也会产生变化，强行让相邻输出一样反而会被惩罚。

循环状态让模型在推理时能利用前几帧的信息。时间损失则只在训练时用，比较预测与参考序列各自的帧间变化，推理时无需再提供参考帧。

## 第 14 讲 · 实时渲染中的工业界技术

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf)

### 抗锯齿与采样位置

斜边穿过一个像素，中心点只能给出覆盖或未覆盖两种答案。如果要估计它覆盖了多大面积，可以在像素内多取几个样本。不同抗锯齿方法的开销，主要取决于额外样本在哪一步产生，以及是否要重新着色。

| 方法 | 如何得到额外信息 | 主要代价或局限 |
| --- | --- | --- |
| SSAA | 在更高分辨率下渲染，再低通滤波、降采样 | 覆盖、深度和着色都要多算 |
| MSAA | 每像素做多次覆盖与深度测试，同一图元的样本通常共享着色结果 | 能改善几何边缘，高频着色仍可能闪烁 |
| FXAA、SMAA | 在最终图像上检测边缘，按局部形状混合颜色 | 原图里完全没有采到的细节很难恢复 |
| TAA | 每帧略微偏移投影，让同一像素在不同帧覆盖不同的子像素位置 | 依赖运动向量、重投影和历史有效性判断 |

![像素内部一个采样位置和多个子像素采样位置的覆盖效果](/images/games202/14-rendering-pipeline/p20-subpixels.png)
*右侧在一个像素内获得更多覆盖信息。TAA 把获取这些样本的工作分散到连续多帧里。 [第 14 讲 · p.20](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=20)*

4× MSAA 能改善栏杆轮廓的锯齿。用细长的三角形建模，四个覆盖样本里可能两个落在栏杆上，两个落在背景上。两块表面分别着色，再按覆盖比例合成，就得到中间亮度。

再把栏杆换成一面平墙上的黑白纹理。四个样本全都属于同一个三角形，若着色器只运行一次，就只取到一次纹理结果。高光落在三角形内部时也有类似问题。增加覆盖样本数未必能解决这些闪烁，还需要纹理预滤波、提高着色采样率或跨帧采样。

[第 22 页的四幅小图](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=22)画的是另一条思路。图像上已有一段阶梯状的黑白分界，可以沿边查找转折点，推测斜线本来从哪里穿过，再决定两侧像素混合多少。MLAA、SMAA 这类方法就利用了邻域里的形状。若一根比像素还窄的栏杆已经完全消失，局部再也找不到那条边。

### TAA 中的投影抖动与运动向量

假设一条静止的黑白边界穿过像素，四个子像素位置中有三个落在白色区域。每帧都采中心，重复四次仍然只有纯黑或纯白。让投影[每帧偏移一点](https://www.leiy.cc/publications/TAA/TAA_EG2020_Talk.pdf#page=7)，依次采这四个位置，等权平均后就能估计白色区域占这个像素的 75%。

抖动加在投影矩阵上，即使相机和场景完全静止，两次投影坐标相减也可能非零。看[时间抗锯齿的采样和重投影](https://www.leiy.cc/publications/TAA/TemporalAA.pdf#page=2)，设栏杆上一点原本投在横坐标 100，上一帧的抖动是 $-0.25$，这一帧是 $+0.25$，向后查找的位移就成了 $99.75-100.25=-0.5$。

沿用[第 12 讲的运动向量方向](#相机运动与物体运动)，设 $j_t$ 是加在第 $t$ 帧投影坐标上的抖动，$m$ 是去除抖动的位移，$m'$ 是保留抖动的位移，则

$$
m'=m+j_{t-1}-j_t
$$

若历史图像已经重建在固定的像素网格上，需要的是 $m=0$。若想在上一帧带抖动的原始缓冲里找同一处投影，则要计入那半个像素。判断时先看读的是哪一张图，以及程序给出的运动向量是否已经扣掉抖动。

### 时间超分辨率

从 540p 恢复到 1080p，宽高各增加到两倍，输出像素数增加到四倍。前几帧的抖动可以提供不同的子像素样本。刚从遮挡后露出的区域却没有这些样本。

假设低分辨率的一个像素来自四个高分辨率子像素的平均，结果是 0.5。四个位置都为 0.5、左黑右白、上黑下白，都能产生相同的结果。已知亮度范围是 $[0,1]$，仍然无法确定一根细线应该沿哪个方向穿过。限制历史颜色可以压住残影，却不能从这个平均数推回四个未知量。

[DLSS 2.0 的时间反馈](https://www.nvidia.com/en-us/geforce/news/nvidia-dlss-2-0-a-big-leap-in-ai-rendering/)借助运动向量，把上一帧高分辨率结果和这一帧低分辨率输入对应起来。对照课件里的[双三次放大](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=25)、[时间重建](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=26)和[原生分辨率加 TAA](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=27)，可以先看中央树干的轮廓，再看枝叶间的细缝。只看放大后的单帧，细节清晰并不保证移动起来没有闪烁。

回到[第一讲的帧时间](#降分辨率能省下的开销)。和像素数无关的部分用掉 8 ms，降到四分之一像素后，着色再花 3 ms。若想达到 90 fps，留给[重建算法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=28)的只剩 $1000/90-8-3\approx0.11$ ms。即使原来 2 ms 的重建时间能砍半，也只能做到约 83 fps。这时就得回头看看那 8 ms 里哪些工作能省掉。

### 深度预处理与延迟着色

一个像素上可能先后画过地面、桌子和桌上的杯子，最后只看到杯子。如果光照计算很贵，先前为地面和桌子做的着色就白算了。

两种方法都把光照推迟到第二遍，区别在于第二遍还要不要再画一次原来的几何。

- [深度预处理（Z-prepass）](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=30)先只写不透明几何的深度，第二遍再画一次场景。若两遍几何一致，可以用相等深度测试提前排除被挡住的片元。片元着色贵、重复覆盖多时比较划算，代价是多做一次顶点变换。
- [延迟着色（Deferred Shading）](https://learnopengl.com/Advanced-Lighting/Deferred-Shading)第一遍把深度、法线、材质等属性写入 G-buffer。第二遍画一个全屏三角形就能逐像素读回可见表面属性并计算光照，主要的额外开销在存储和带宽上。

假设 G-buffer 每像素占 16 字节，分辨率为 $1920\times1080$，一帧就有约 33 MB。每秒 60 帧，每帧完整写入和读出各一次，数据量就接近 4 GB/s。节省的着色计算要和这些读写一起考虑。

一个像素若被两块表面各覆盖一半，可以在两块表面各自着色后平均颜色。若先平均它们的深度和法线，可能凭空得到一个悬在半空、朝向也不对的表面。这也是延迟着色结合 MSAA 时需要区分不同表面样本的原因。

还有一个类似的例子。玻璃橱窗前有反光，橱窗后有货架，两层都对相机可见。只保留最近一层的深度和法线，会连货架的材质一起丢掉。因此常把不透明表面先画完，再单独处理需要多层混合的透明表面。

### 分块着色与分簇着色

即使只给可见像素着色，若每个像素都遍历场景中的所有灯，开销仍然随光源数增长。局部光源离得够远时贡献很小，可以按能够产生显著影响的范围筛选。

- **Tiled Shading** 把屏幕切成小块，例如 $32\times32$ 像素。为每块列出可能照到它的灯，块内像素只遍历这张表。
- **Clustered Shading** 再沿深度方向切分。近处的栏杆和远处的墙投到同一个屏幕块时，可以分别使用近处和远处的灯光列表。

![相机视锥在屏幕方向和深度方向都被分割，局部光源只与部分小格相交](/images/games202/14-rendering-pipeline/p32-clusters.png)
*把沿视线延伸的一整列拆成多个深度区间，就能排除只照亮前景或只照亮背景的灯。 [第 14 讲 · p.32](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=32)*

[筛灯的第一步](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=31)是估计一盏灯能影响多远。简化为各向相同的点光源，正对光源时辐照度为 $I/r^2$。若低于阈值 $\tau$ 就忽略，可以把有效范围近似成半径 $\sqrt{I/\tau}$ 的球。阈值降到原来的四分之一，球半径变成两倍。筛选变保守，漏掉小贡献的可能性变小，每个簇要处理的灯却更多。

从相机看，一个屏幕块对应一个向远处张开的锥台。给锥台限定近、远深度以后，测试灯的球体与它是否相交。通过测试的灯只是候选，具体像素仍要算方向、衰减和阴影。若一盏灯的范围覆盖整个场景，怎么切块都不会把它筛掉。分块和分簇决定要算哪些光源，前向和延迟着色决定何时算光照，这两组选择可以组合。

若可见像素数为 $P$，总光源数为 $N$，平均每簇保留 $k$ 盏灯，逐像素光照计算量就从约 $PN$ 降到 $Pk$。此外还需要构建和存储每簇的光源列表。

例如同一个街角有 200 盏灯，屏幕上有约 200 万个可见像素。全遍历约要做 4 亿次像素与灯的配对测试。若每个像素所属的簇平均只留 8 盏灯，这一部分约剩 1600 万次。配对数缩小了 25 倍，整帧耗时还取决于建表、访存、阴影和其他步骤。

### 级联阴影图与级联 LPV

拿一张宽 1024 纹素的平行光阴影图，横向覆盖 100 m 时，一个纹素约代表 9.8 cm，近处的细栏杆可能连一个纹素都占不到。若把同宽的图只分给相机附近的 10 m，一个纹素就能细到约 9.8 mm。这样做的代价是，远处还需要别的图来覆盖。

级联阴影图（Cascaded Shadow Maps，CSM）沿观察深度把视锥分成几段，每段从光源方向单独生成一张阴影图。近段覆盖的世界范围小，同样数量的纹素落得更密。远段用较低的空间精度覆盖更大的范围。

![左侧为不同分辨率的级联光照传播体，右侧为按相机视锥分段的阴影图](/images/games202/14-rendering-pipeline/p34-cascades.png)
*阴影图可以按观察距离分段，LPV 也可以在相机附近用细网格、远处用粗网格。 [第 14 讲 · p.34](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=34)*

[同一页上的级联 LPV](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=34)也在相机附近用细网格，外围用粗网格。阴影图按相机深度选段，再到光源空间查询遮挡。LPV 则直接在三维空间查询沿不同方向传播的光。相邻层级交界处通常保留一段重叠区域，逐步调整两级的权重，避免亮度和清晰度突然跳变。

### 几何细节层次（LoD）与 Nanite

几何 LoD 可以按物体的屏幕投影大小选择三角形数量。若投影尺寸在 9.9 和 10.1 个像素之间变化，只设一个 10 像素的阈值，两个模型就会反复切换。可以放大到 11 个像素时才用细模型，缩小到 9 个像素时再退回粗模型，中间沿用原来的级别。

近处建筑的雕花占满画面，背面的屋檐可能只占几行像素。给整栋楼选同一级网格，要么正面的细节不够，要么背面也要付出高昂的几何代价。可以把网格分成较小的区域，分别选择投影误差足够小的一层。课件以虚幻引擎 5（UE5）的 [Nanite](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=35) 引出这个思路。

一边用粗网格，另一边用细网格，两边若分别简化共享边界，接缝处就会裂开。还要考虑[几何数据的加载和剔除](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=36)。相机转身后才发现精细网格没读进显存，显示再高的细节也来不及。TAA 能缓和切换时的像素跳变，填不上几何本身的裂口。

### 混合全局光照

地板上的反射光线，可以先查[屏幕深度](#屏幕空间反射ssr)。若在画面内找到可靠交点，就能复用已经算好的颜色。若光线越过屏幕边缘，或者需要查询被前景挡住的表面，就要转到三维场景里继续追踪。

近处可以用物体级的高分辨率[距离场](#距离场与球面追踪)保留轮廓，远处改查覆盖整片场景的粗距离场。硬件光线追踪也可以对简化后的几何求交。变化较缓的漫反射间接光，还可以存进空间中的辐照度探针，着色时在附近探针之间插值。这样，高光反射保留了方向和交点信息，漫反射则能让邻近表面复用光照。

比如[动态漫反射全局光照（DDGI）](https://research.nvidia.com/publication/2019-05_dynamic-diffuse-global-illumination-ray-traced-irradiance-fields)。想象一堵很薄的墙，左边是亮堂的客厅，右边是没开灯的卧室。卧室里贴着墙的着色点，最近的探针很可能在客厅。只按几何距离给探针分配权重，光就会穿墙。

探针还可以记录不同方向上射线命中距离的均值和平方均值。如果探针到着色点有 0.6 m，向那边发出的射线却几乎都在 0.2 m 处撞墙，就应该降低这枚探针的权重。这里刚好用到了第 4 讲的深度矩。那时用它们估计着色点能否看见光源，现在用它们判断能否借用探针里的光照。

在[混合方案](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=38)里，找到交点后还得知道交点朝着色点发出了多少光。比如橱窗刚移出画面时，地板上的倒影应该还在。屏幕追踪原本能直接读到窗户的颜色，改用距离场只能知道光线在哪里碰到了窗户，还得重新查询材质和光照。即使两套方法求得的交点完全相同，只要材质细节或照明更新频率有差别，转动相机时就可能看见倒影的亮度跳变。

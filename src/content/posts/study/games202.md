---
title: "GAMES202 学习笔记"
published: 2026-09-07
updated: 2026-12-26
description: "实时阴影、环境光照与全局光照，微表面着色、实时光线追踪与降噪，以及渲染管线中的采样和光照计算。"
tags: [GAMES202]
toc: true
draft: true
---

[闫令琪 · GAMES202 高质量实时渲染 · 2021 年春季](https://sites.cs.ucsb.edu/~lingqi/teaching/games202.html)

## 第 1 讲 · 实时渲染概述

### 一帧能用多少时间

单独渲染一张图，可以增加采样次数，等噪声降下来再看结果。转动相机时，画面得跟着动。每秒 30 帧，平均每帧有 $1000/30\approx33.3$ 毫秒。提高到每秒 90 帧，这段时间就缩短到 11.1 毫秒。

假设目标是每秒 60 帧，几何和着色已经花了 12 毫秒，阴影和后处理就只剩约 4.7 毫秒。在这段时间里，**哪种误差更容易被看出来**？阴影边缘稍微软一点，单看一帧很难察觉。可要是相机一动，边缘就在明暗之间来回跳，即使每一帧单独看都很清楚，连起来也会闪烁。

### 可编程管线、预计算和光线追踪

可编程着色器允许我们决定顶点怎样变换、每个片元怎样着色。GPU 负责并行执行这些程序，并完成三角形光栅化、深度测试等操作。

<figure>
  <img src="/images/games202/01-overview/p58-relighting.png" width="555" height="455" loading="lazy" alt="同一组餐具在四种环境光下的渲染结果">
  <figcaption>固定几何和视点，只改变入射光。桌上的阴影、高光和反射都会跟着变。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_01.pdf#page=58" target="_blank" rel="noopener noreferrer">第 1 讲 · p.58</a></figcaption>
</figure>

如果餐具和桌子的位置、材质都固定，可以先算出各个方向的光经过场景后对每个点的贡献。换一张环境贴图，更新的是各方向照进来的光有多强，光在场景中怎样传播可以复用。预计算省下的时间，取决于场景里有多少量能保持不变。

<figure>
  <img src="/images/games202/01-overview/p59-ray-tracing.png" width="1030" height="385" loading="lazy" alt="跑车和室内场景的低采样率光线追踪预览">
  <figcaption>少量光线就能给出反射和间接光的线索，单帧的采样噪声仍然很明显。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_01.pdf#page=59" target="_blank" rel="noopener noreferrer">第 1 讲 · p.59</a></figcaption>
</figure>

光线追踪可以直接查询沿某个方向会碰到什么。每像素只追踪少量路径时，一次采样很可能恰好打到亮处，也可能落在暗处。要得到稳定的画面，还得利用相邻像素和前几帧的样本。

## 第 2 讲 · 渲染管线、着色语言与渲染方程

### 从顶点到帧缓冲

<figure>
  <img src="/images/games202/02-pipeline/p05-pipeline.png" width="1025" height="650" loading="lazy" alt="图形管线中顶点、三角形、片元和像素的变化">
  <figcaption>顶点经变换后按索引或顺序组装成图元。光栅化确定图元覆盖的采样位置，片元着色和深度测试决定最后写入的结果。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_02.pdf#page=5" target="_blank" rel="noopener noreferrer">第 2 讲 · p.5</a></figcaption>
</figure>

顶点着色器把模型空间中的位置变换到裁剪空间。用列向量表示这一变换，得到

$$
p_{\rm clip}=PVMp_{\rm model}.
$$

模型矩阵 $M$ 把物体放进世界，观察矩阵 $V$ 把场景变换到相机坐标系，投影矩阵 $P$ 决定视野。裁剪之后做透视除法，再经过视口变换，顶点才有屏幕上的位置。

一个三角形只给了三个顶点，光栅化后却可能覆盖几万个采样点。光栅器在屏幕上确定覆盖范围，再对顶点属性插值。若同一位置有多个三角形产生的片元，深度测试负责比较它们的远近。

两块一样长的地砖从脚下向远处铺开。中间那道砖缝把它们的总长平分，投到屏幕上，近处的砖却显得更长。若直接在屏幕上对纹理坐标做线性插值，砖缝就会被画在线段的中点。

透视校正仍用屏幕上的插值权重。对纹理坐标 $u$，分别插值 $u/w$ 和 $1/w$，再把前者除以后者。这里的 $w$ 是裁剪坐标的第四个分量。假设近、远两端的 $u$ 分别为 0 和 1，$w$ 分别为 1 和 3。在屏幕中点，两端的权重各占一半，得到

$$
u=\frac{(0/1+1/3)/2}{(1/1+1/3)/2}=\frac14.
$$

也就是说，屏幕上走了一半，在地面上才走了全长的四分之一。

### OpenGL 的一次渲染

课上用画油画来解释一次渲染（pass）。

1. **放置模型**。准备顶点、法线、纹理坐标和索引，用模型矩阵确定物体的位置和朝向。
2. **架好画架**。确定从哪里看，设置观察和投影矩阵，选定本次绘制用的帧缓冲。
3. **挂上画布**。给离屏帧缓冲挂接颜色、深度等附件。需要在下一遍读取的结果可以写进纹理。
4. **绘制**。绑定着色器程序和输入纹理，发出绘制命令。

画架可以换画布。比如第一遍从光源看，把深度写进纹理。第二遍换到相机，从这张纹理读取光源能看到的最近表面，就能判断眼前的点是否处在阴影里。

### GLSL 中的数据传递

以课件中的 WebGL 着色器为例，光源位置在一次绘制中保持不变，每个顶点的法线却各不相同。它们通过不同的方式送进着色器。

| 数据 | 作用范围 | 例子 |
| --- | --- | --- |
| `attribute` | 随顶点变化 | 位置、法线、纹理坐标 |
| `uniform` | 一次绘制中共享 | 变换矩阵、光源位置、纹理采样器 |
| `varying` | 顶点着色器写出，插值后交给片元着色器 | 着色点的位置、法线和纹理坐标 |

计算光照时，位置、法线和光照方向要在同一坐标系里。单位法线经过插值后，长度通常小于 1，点乘之前要重新归一化。检查法线时，可以直接把 $\tfrac12(\mathbf n+\mathbf 1)$ 当成 RGB 输出，三个分量就从 $[-1,1]$ 映到了 $[0,1]$。

### 渲染方程里的可见性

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

把半球分成许多小块，每一块对积分的贡献约为被积函数在该处的值乘以立体角 $\Delta\omega$。按极角 $\theta$ 和方位角 $\phi$ 划分时，单位球面上的小块沿两个方向的边长分别约为 $\Delta\theta$ 和 $\sin\theta\,\Delta\phi$，因此

$$
\mathrm d\omega=\sin\theta\,\mathrm d\theta\,\mathrm d\phi.
$$

在经纬度环境贴图上，靠近极点和靠近赤道的两行像素一样多，可前者对应的纬线短得多。直接对像素求平均，会高估两极附近的光照。

<figure>
  <img src="/images/games202/02-pipeline/p37-direct.png" width="1120" height="840" loading="lazy" alt="只计算直接光照时，庭院的拱廊大部分处在黑暗中">
  <figcaption>光源被墙和拱顶挡住，廊内许多点的直接光照为零。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_02.pdf#page=37" target="_blank" rel="noopener noreferrer">第 2 讲 · p.37</a></figcaption>
</figure>

<figure>
  <img src="/images/games202/02-pipeline/p39-indirect.png" width="1120" height="840" loading="lazy" alt="同一庭院加入间接光后的结果">
  <figcaption>阳光先照到地面和墙壁，再反射进拱廊。阴影里的细节随间接光出现。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_02.pdf#page=39" target="_blank" rel="noopener noreferrer">第 2 讲 · p.39</a></figcaption>
</figure>

沿着被挡住的方向看，光源虽然不可见，挡在前面的墙本身却可能很亮。把这个方向上的直接光贡献置零，仍然要考虑从墙上反射过来的光。

## 第 3 讲 · 实时阴影（一）Shadow Mapping、PCF 与 PCSS

### 从光源和相机各画一遍

一块地板能被相机看见，同时也可能被桌子挡住，照不到灯光。判断一个点有没有直接光照，可以把光源当作另一台相机，检查**它能否从光源的位置被看见**。

<figure>
  <img src="/images/games202/03-shadow-mapping/p10-visibility.png" width="510" height="510" loading="lazy" alt="相机看见的地面点沿光线方向被前方物体遮挡">
  <figcaption>从光源连向地面的线段先碰到遮挡物，从相机连向这个点的线段却一路畅通。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=10" target="_blank" rel="noopener noreferrer">第 3 讲 · p.10</a></figcaption>
</figure>

**第一遍从光源看。** 用深度测试保留每个采样位置最近的表面，把深度存成 Shadow Map。记这张图在纹理坐标 $(u,v)$ 处的值为 $D(u,v)$。

**第二遍从相机看。** 把当前片元对应的三维点 $p$ 变换到光源的裁剪空间，做透视除法和坐标映射，得到 $(u,v,z_r)$。用与第一遍相同的深度约定，假设离光源越远深度越大，并给比较留出偏移量 $b$，则

$$
V(p)=
\begin{cases}
1,&z_r\le D(u,v)+b,\\
0,&z_r>D(u,v)+b.
\end{cases}
$$

这里比较的两个深度都从光源出发。相机深度只能判断相机前面的遮挡关系。

### 自遮挡和锯齿

Shadow Map 的一个纹素覆盖一小块表面，却只存了一个深度。假设光斜照在平面上，纹素中心稍靠近光源，边缘稍远。边缘的点查到中心的深度，就会误以为前面还有一层表面，地面上出现一条条暗纹。光线越贴近平面，同一纹素内的深度差越大。

<figure>
  <img src="/images/games202/03-shadow-mapping/p18-bias.png" width="716" height="448" loading="lazy" alt="光源发出的采样线与相机看到的地面位置不同，橙色线段标出了深度偏移">
  <figcaption>比较时留出一点余量，可以容纳同一块表面上的深度差。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=18" target="_blank" rel="noopener noreferrer">第 3 讲 · p.18</a></figcaption>
</figure>

偏移量 $b$ 太小会留下暗纹，太大会把真实遮挡也忽略掉，物体的影子看起来离开了地面。可以根据表面斜率调节偏移量。对封闭模型，还可以记录前后两层深度的中点来区分表面内外，但要多取一层深度。

阴影轮廓的锯齿来自空间采样不足。放大偏移量只能改变比较的阈值，补不回阴影边界缺少的样本。

### 把可见性从光照积分中分离

面光源的一部分被挡住时，点 $p$ 还能收到其余部分的光。设 $S$ 是从 $p$ 看去光源占据的方向范围，$G=L_{\rm light}f_r\cos\theta_i$ 是每个方向在无遮挡时的贡献密度。常用的近似是先求出光源有多大比例可见，再乘以无遮挡时的光照。

<figure>
  <img src="/images/games202/03-shadow-mapping/p25-integral.png" width="1257" height="274" loading="lazy" alt="两个函数乘积的积分近似为第一个函数的平均值乘第二个函数的积分">
  <figcaption>如果其中一项在这块区域内近似常数，提到积分外造成的误差就很小。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=25" target="_blank" rel="noopener noreferrer">第 3 讲 · p.25</a></figcaption>
</figure>

<figure>
  <img src="/images/games202/03-shadow-mapping/p26-visibility-integral.png" width="1717" height="353" loading="lazy" alt="将可见性从直接光照积分中分离，得到平均可见性与无遮挡光照的乘积">
  <figcaption>令第一项为可见性，第二项包含入射光、BRDF 和余弦项。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=26" target="_blank" rel="noopener noreferrer">第 3 讲 · p.26</a></figcaption>
</figure>

这里忽略了**被遮住的部分原本有多亮**。把光源按立体角均分成两块，假设它们对光照的贡献分别是 9 和 1。无论挡住哪一块，平均可见性都是 0.5，估计值都是 5。实际留下的光却可能是 1，也可能是 9。

记在 $S$ 上按立体角取平均为 $\langle\cdot\rangle$。逐方向相乘再取平均，得到 $\langle VG\rangle$。先分别平均再相乘，得到 $\langle V\rangle\langle G\rangle$。两者相差一个协方差。

$$
\langle VG\rangle-\langle V\rangle\langle G\rangle
=\operatorname{Cov}(V,G).
$$

亮处恰好被挡住时，$G$ 大的地方 $V$ 小，协方差为负，估计就偏亮。一盏亮度均匀的小面光源照在漫反射表面上，$G$ 在光源范围内变化很小，遮住一半，直接光照也就大约减半。

### PCF 先比较深度，再平均

对接收点附近的多个 Shadow Map 纹素分别做深度比较，得到一组 0 和 1，再取加权平均。这就是 Percentage Closer Filtering（PCF）。

$$
\begin{aligned}
v_q &=\mathbf 1[z_r\le D(q)+b],\\
V_{\rm PCF}(p)&=\sum_{q\in N(u,v)}w_q v_q .
\end{aligned}
$$

其中 $\mathbf 1$ 表示比较通过时取 1，否则取 0。窗口 $N(u,v)$ 内的权重 $w_q$ 之和为 1。课上的 $3\times3$ 窗口里，9 次比较有 6 次通过，等权平均后可见性为 $6/9$。如果先平均深度，再和 $z_r$ 比一次，结果仍然只有 0 和 1。

固定分辨率下，把 PCF 窗口从 $3\times3$ 加到 $7\times7$，比较的样本多了，边缘的过渡也更宽。可是同一件物体投下的影子，有的地方需要清晰的边缘，有的地方需要很宽的过渡。

<figure>
  <img src="/images/games202/03-shadow-mapping/p33-pcf.png" width="980" height="540" loading="lazy" alt="同一螺旋物体投在地面上的阴影，左侧边缘有阶梯，右侧更平滑">
  <figcaption>固定大小的 PCF 能缓和锯齿，影子的不同部分却都用了相同的滤波范围。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=33" target="_blank" rel="noopener noreferrer">第 3 讲 · p.33</a></figcaption>
</figure>

### PCSS 让滤波范围随遮挡距离变化

笔尖碰到纸面时，接触处的影子很清楚。笔杆逐渐离开纸面，影子的边缘也越来越宽。原因是光源有面积，接收点从完全见不到光源，移动到能看见整个光源，需要经过一段半影区。

<figure>
  <img src="/images/games202/03-shadow-mapping/p37-penumbra.png" width="741" height="983" loading="lazy" alt="面光源两端的光线掠过遮挡物边缘，在接收面上围出半影">
  <figcaption>遮挡物上下两组三角形相似。光源宽度对应半影宽度，光源到遮挡物的距离对应遮挡物到接收面的距离。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_03.pdf#page=37" target="_blank" rel="noopener noreferrer">第 3 讲 · p.37</a></figcaption>
</figure>

在光源、遮挡物和接收面相互平行的截面里，光源两端发出的光线恰好擦过同一条遮挡边。边的两侧各形成一个三角形。设光源宽度为 $w_L$，光源到遮挡物和接收面的距离分别为 $d_b$、$d_r$。由相似三角形得到

$$
w_{\rm penumbra}=w_L\,\frac{d_r-d_b}{d_b}.
$$

遮挡物贴近接收面时，$d_b\approx d_r$，半影宽度趋近于零。保持接收面不动，把遮挡物移向光源，分子增大、分母减小，影子就更软。相似三角形用的是沿光源视轴的线性距离。用透视投影生成阴影图时，深度值能直接用来比较先后，代入上式之前却要先还原成线性深度。

[Percentage Closer Soft Shadows](https://developer.download.nvidia.com/shaderlibrary/docs/shadow_PCSS.pdf)（PCSS）分三步计算。

1. 在 Shadow Map 上搜索可能遮挡接收点的区域，取出深度小于接收点的样本，求它们的平均深度，估计 $d_b$。没有遮挡物时直接返回全亮。
2. 由 $d_b$ 和 $d_r$ 估计半影宽度，再按光源投影换算成纹理中的滤波范围。
3. 在这个范围内执行 PCF，得到软阴影。

两次查询的范围容易混淆。第一次还不知道遮挡物在哪里，要从接收点向光源两端连线，圈出可能挡光的范围。第二次已经有了 $d_b$，才能估计半影。两根笔杆一近一远时，平均深度只给出一种半影宽度，很难同时保留两条影子各自的软硬程度。

## 第 4 讲 · 实时阴影（二）VSSM、矩阴影图与距离场

### 从逐次比较到深度分布

PCSS 要两次访问一片纹理区域。搜索遮挡物时需要知道较浅样本的平均深度，计算可见性时需要知道有多少样本通过深度比较。光源越大，需要覆盖的区域通常越大。

在一个窗口里随机取一个纹素，记它到光源的线性深度为 $Z$，接收点的深度为 $t$。忽略偏移量，等权 PCF 要算的就是 $P(Z\ge t)$。如果有窗口内完整的深度直方图，把深度大于或等于 $t$ 的频率加起来就能得到答案。

<figure>
  <img src="/images/games202/04-shadow-filtering/p31-distribution.png" width="885" height="370" loading="lazy" alt="两种几何表面投影到深度图后形成的单峰和多峰分布">
  <figcaption>同一个窗口可能只覆盖一个连续表面，也可能同时覆盖近处的遮挡物和远处的地面。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_04.pdf#page=31" target="_blank" rel="noopener noreferrer">第 4 讲 · p.31</a></figcaption>
</figure>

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

取两个窗口，各有 10 个等权样本，接收点深度 $t=8$。

| 窗口内的深度 | PCF 通过数 | VSM 估计的可见性 |
| --- | --- | --- |
| 5 个 4，5 个 8 | 5 个 | 50% |
| 2 个 2，8 个 7 | 0 个 | 50% |

两组的均值都是 6，平方均值都是 40，方差都是 4。代入上界只能得到 $4/(4+2^2)=0.5$。第二组明明没有一个样本能通过比较，结果却亮了一半。这就是漏光。即使用积分图把两个均值算得完全准确，漏光依然存在。

### VSSM 估计遮挡物深度

Variance Soft Shadow Mapping（VSSM）把同样的统计量用于 PCSS 的两次查询。先在搜索窗口中估计可见比例 $v$，把窗口里的样本分成两组。

$$
\mu=(1-v)\,\bar z_{\rm block}+v\,\bar z_{\rm lit}.
$$

如果接收面近似平坦，未遮挡部分的平均深度可以用 $t$ 近似，于是

$$
\bar z_{\rm block}\approx\frac{\mu-vt}{1-v}.
$$

代入上面第一组数据，得到 $(6-0.5\times8)/0.5=4$，正好是遮挡物深度。第二组也会算出 4，可它的全部样本都是遮挡物，平均深度应当是 6。这个误差还会传到半影宽度里。

当 $v=1$ 时，分母为零，简化算法按全亮处理。其余情况先估计半影宽度，再到**新的滤波窗口**里重新查询均值和方差。接收面起伏大时，$\bar z_{\rm lit}\approx t$ 也容易失效。[VSSM 论文](https://jankautz.com/publications/VSSM_PG2010.pdf)把这类窗口细分，让每个小区域里的接收面更接近平面。

### 矩形区域的平均值

Mipmap 每一层都预先合并了相邻纹素。根据窗口尺寸选层并插值，能快速得到近似均值。窗口的位置和形状未必与纹理层级对齐，因此结果会有偏差。

积分图（Summed-Area Table，SAT）在每个位置存下从左上角到这里的矩形总和。对 $z$ 和 $z^2$ 分别建表，就能用四个角的值求出任意轴对齐整数矩形内的两个和，再除以纹素数得到均值。

<figure>
  <img src="/images/games202/04-shadow-filtering/p28-sat.png" width="1120" height="185" loading="lazy" alt="用四个前缀矩形的和相减再相加，得到蓝色查询区域的和">
  <figcaption>先减去上方和左方多余的矩形。左上角被减了两次，最后要加回来一次。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_04.pdf#page=28" target="_blank" rel="noopener noreferrer">第 4 讲 · p.28</a></figcaption>
</figure>

### Moment Shadow Mapping

继续看刚才的两个窗口。第一组的三次方均值是 288，第二组是 276。只要再多存一项，它们就能被区分开。[Moment Shadow Mapping](https://momentsingraphics.de/Media/I3D2015/MomentShadowMapping.pdf)（MSM）保存 $z,z^2,z^3,z^4$，用前四阶矩约束可能的深度分布，给可见性求一个更紧的界。代价是纹理存储和重建计算量都会增加。

<figure>
  <img src="/images/games202/04-shadow-filtering/p38-moments.png" width="875" height="285" loading="lazy" alt="拱廊中方差阴影图与四阶矩阴影图的漏光对比">
  <figcaption>观察左图箭头所指的拱顶和墙角。加入高阶矩后，右图保留了这些区域的遮挡。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_04.pdf#page=38" target="_blank" rel="noopener noreferrer">第 4 讲 · p.38</a></figcaption>
</figure>

### 距离场与球面追踪

有符号距离场（SDF）在空间中的每一点记录到最近表面的距离。约定物体外部为正，内部为负，表面满足 $d(p)=0$。

从物体外一点 $p$ 出发，以 $d(p)$ 为半径画球。因为最近的表面也在这么远的地方，球内没有任何表面。沿单位方向 $\omega$ 前进 $d(p)$，就不会越过第一个交点。这给出了 Sphere Tracing 的步长。

$$
p_{k+1}=p_k+d(p_k)\,\omega.
$$

离表面远时可以大步前进，靠近表面时步长自动缩小。距离小到一定程度就认为命中，走到光源仍未命中则中心光线可见。发射阴影射线时要先从表面稍微移开，否则起点的距离为零，第一步就会命中自己。只要步长**不超过到最近表面的距离**，这一步就是安全的。步长偏小，通常只是多走几步。若把距离场存在粗网格中，插值结果高估了距离，就有可能一步跨过薄墙。

### 从空球估计半影

<figure>
  <img src="/images/games202/04-shadow-filtering/p12-safe-angle.png" width="430" height="450" loading="lazy" alt="一条射线上三个采样点各自的空球，以及从起点引出的切线">
  <figcaption>空球半径相同，离起点越远，张开的角度越小。沿光线各处最窄的角度限制了有多少光能通过。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_05.pdf#page=12" target="_blank" rel="noopener noreferrer">第 5 讲 · p.12</a></figcaption>
</figure>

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

<figure>
  <img src="/images/games202/04-shadow-filtering/p06-sdf-shadow.png" width="1025" height="305" loading="lazy" alt="同一拱形物体的距离场软阴影与硬阴影">
  <figcaption>左图靠近墙脚的影子较实，离墙越远边缘越模糊。右图只沿一个方向判断相交。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_05.pdf#page=6" target="_blank" rel="noopener noreferrer">第 5 讲 · p.6</a></figcaption>
</figure>

## 第 5 讲 · 实时环境光照（一）预滤波与 Split Sum

### 环境贴图与预滤波

环境贴图把远处各个方向的入射辐亮度存进一张球面贴图或立方体贴图。光源足够远时，场景里各点查询同一个方向就能得到相同的环境光。局部遮挡另算。

先忽略遮挡。光滑表面的高光只接收镜面反射方向附近的光，粗糙表面会把更大范围内的环境光混合起来。对每个像素重新采样这么多方向开销很大，可以按不同粗糙度提前过滤环境贴图。

<figure>
  <img src="/images/games202/05-environment-lighting/p25-prefilter.png" width="990" height="400" loading="lazy" alt="同一张森林环境贴图按逐渐增大的范围预滤波">
  <figcaption>粗糙度增大时，树枝等高频细节逐渐消失，天空和地面的大块明暗仍然保留。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_05.pdf#page=25" target="_blank" rel="noopener noreferrer">第 5 讲 · p.25</a></figcaption>
</figure>

运行时根据视线 $\mathbf v$ 和法线 $\mathbf n$ 得到镜面反射方向 $\mathbf r=2(\mathbf n\cdot\mathbf v)\mathbf n-\mathbf v$，再按粗糙度选择对应层级。两层之间可以插值。

### Split Sum 的两项

只看镜面反射分量，记 $W=f_r\cos\theta_i$。先看一个恒等式。当 $\int_{\Omega^+} W\,\mathrm d\omega_i>0$ 时，定义入射光的加权平均

$$
\bar L_W=
\frac{\int_{\Omega^+} L_i W\,\mathrm d\omega_i}
     {\int_{\Omega^+} W\,\mathrm d\omega_i}.
$$

如果能查到这个平均值，乘回分母就能精确还原积分。麻烦在于 $W$ 还随法线、视角和材质变化。Split Sum 用一张按反射方向和粗糙度查询的环境贴图去近似这个平均值。

$$
\begin{aligned}
L_{\rm spec}
&=\bar L_W\int_{\Omega^+}W(\omega_i)\,\mathrm d\omega_i\\
&\approx\bar L(\mathbf r,\alpha)
\int_{\Omega^+}W(\omega_i)\,\mathrm d\omega_i.
\end{aligned}
$$

**第一项是环境光的加权平均。** [UE4 的预滤波](https://cdn2.unrealengine.com/Resources/files/2013SiggraphPresentationsNotes-26915738.pdf)在生成每一层时令 $\mathbf n=\mathbf v=\mathbf r$。这样只需考虑以 $\mathbf r$ 为中心、随粗糙度 $\alpha$ 变宽的分布。从很低的角度看粗糙地面上的灯光倒影，亮斑会沿一个方向拉长，预滤波时用的对称分布很难保留这种形状。

**第二项是材质对单位环境光的响应。** 让每个方向照进来的辐亮度都等于 1，得到的镜面反射就是 $\int W\,\mathrm d\omega_i$。微表面模型中，Schlick 近似把菲涅尔项写成

$$
\begin{aligned}
F_c&=(1-\mathbf v\cdot\mathbf h)^5,\\
F&=F_0(1-F_c)+F_c,
\end{aligned}
$$

其中 $\mathbf h$ 为入射与出射方向的半程向量，$F_0$ 为正入射反射率。把其余因子记作 $K$，即 $W=KF$。展开积分后，$F_0$ 可以提到积分号外面。

$$
\begin{aligned}
A &= \int_{\Omega^+}K(1-F_c)\,\mathrm d\omega_i,\\
B &= \int_{\Omega^+}KF_c\,\mathrm d\omega_i,\\
\int_{\Omega^+} W\,\mathrm d\omega_i &=F_0A+B.
\end{aligned}
$$

对固定的各向同性微表面模型，$A$ 和 $B$ 只依赖粗糙度和 $\mathbf n\cdot\mathbf v$，可以存进一张双通道查找表。运行时查一次环境贴图、一次表，得到 $\bar L(F_0A+B)$。若整片环境都是同一种颜色，所有归一化的加权平均都相同，这时第一项的近似就没有误差。

<figure>
  <img src="/images/games202/05-environment-lighting/p32-split-sum.png" width="1040" height="345" loading="lazy" alt="两排不同粗糙度的金属球对比数值积分与 Split Sum">
  <figcaption>上排为参考结果，下排为 Split Sum。由左至右，粗糙度增加，高光逐渐铺开。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_05.pdf#page=32" target="_blank" rel="noopener noreferrer">第 5 讲 · p.32</a></figcaption>
</figure>

## 第 6 讲 · 实时环境光照（二）球谐函数与预计算辐射传输

### 把球面上的光照展开

一张环境贴图里，每个方向都可能有光。只为最亮的几个方向生成阴影图，能保留主要阴影，却忽略了其余方向的遮挡。对静止的场景，可见性只取决于着色点和方向。换一片天空时，原来被屋檐挡住的方向依然被挡住。

球谐函数（Spherical Harmonics，SH）把球面上的函数分解成一组不同频率的基函数。取实球谐基 $Y_{\ell m}$，第 $\ell$ 阶有 $2\ell+1$ 个基函数。保留到第 $n$ 阶，共有 $(n+1)^2$ 个系数。

<figure>
  <img src="/images/games202/06-radiance-transfer/p17-sh-basis.png" width="800" height="455" loading="lazy" alt="从零阶到三阶的球谐基函数，依次有一、三、五、七个">
  <figcaption>零阶在所有方向上相同。阶数增加时，基函数能区分球面上更细的方向变化，蓝色和黄色表示正负两种符号。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_06.pdf#page=17" target="_blank" rel="noopener noreferrer">第 6 讲 · p.17</a></figcaption>
</figure>

把双下标简记为 $j$，用 $B_j$ 表示第 $j$ 个基函数。一个系数是环境光 $L$ 和对应基函数的内积。重建时，用这些系数对基函数加权求和。

$$
\begin{aligned}
l_j&=\int_{\mathbb S^2} L(\omega)B_j(\omega)\,\mathrm d\omega,\\
L(\omega)&\approx\sum_j l_j B_j(\omega).
\end{aligned}
$$

正交归一意味着 $\int B_jB_k\,\mathrm d\omega$ 在 $j=k$ 时等于 1，其余为 0。因此求某一项的系数时，其他基函数的贡献恰好抵消。

实际计算系数时，要考虑[每个纹素占据的立体角](https://www.rorydriscoll.com/2012/01/15/cubemap-texel-solid-angle/)。以立方体贴图为例，一个面上的点可写成 $(u,v,1)$，其中 $u,v\in[-1,1]$。设它到球心的距离为 $r=\sqrt{1+u^2+v^2}$。面元的面积乘上投影余弦 $1/r$，再除以距离平方，就得到它在球心处张开的立体角，因此

$$
\Delta\omega\approx\frac{\Delta u\,\Delta v}{r^3}.
$$

角落附近一个纹素覆盖的立体角约为面中心同样大小纹素的 $1/(3\sqrt3)$。六个面的权重加起来应当接近整个球面的面积 $4\pi$。

### 漫反射需要多少方向信息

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

<figure>
  <img src="/images/games202/06-radiance-transfer/p24-irradiance.png" width="1010" height="345" loading="lazy" alt="左侧为精确积分的漫反射球，右侧为二阶球谐近似">
  <figcaption>保留零、一、二阶共 9 项，已经能很好地近似图中的漫反射辐照度。用同样的 9 项重建原始环境贴图，细节会少得多。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_06.pdf#page=24" target="_blank" rel="noopener noreferrer">第 6 讲 · p.24</a></figcaption>
</figure>

这个结论依赖于无遮挡的半球积分。如果屋里只开了一条窗缝，太阳方向稍微变化，墙上的一个点就可能从阴影里进入阳光下。即使墙是漫反射的，可见性也会给方向分布带来高频变化。

### 预计算辐射传输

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

**截断球谐展开会损失细节。** 对保留下来的各项，只要系数积分准确，点积就能给出精确结果。

把环境光加亮一倍，$\mathbf l$ 也加倍，所有点的直接光随之加倍。若移动窗框，改变的却是各点的 $V(p,\omega)$，原来的 $\mathbf t_p$ 就不能照搬了。

<figure>
  <img src="/images/games202/06-radiance-transfer/p38-transfer.png" width="1050" height="620" loading="lazy" alt="同一雕像依次使用无遮挡、考虑阴影和考虑相互反射的传输系数">
  <figcaption>只算可见性时，褶皱和接触处变暗。预计算再包含表面间的反射，附近表面会把一部分光送回暗处。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_06.pdf#page=38" target="_blank" rel="noopener noreferrer">第 6 讲 · p.38</a></figcaption>
</figure>

上式的 $T_p$ 只描述带阴影的直接光照。对固定几何和材质，几种光照叠加后的结果等于它们单独照明的结果之和。预计算每个基光照的响应时，还可以继续追踪反射路径，把间接光一并记入传输系数。

## 第 7 讲 · 实时全局光照（一）光泽表面的 PRT 与 RSM

### 从传输向量到传输矩阵

漫反射表面从各方向看亮度相同，给定环境光向量，一个点只需要输出一个颜色。光泽表面随观察方向 $\omega_o$ 变化，同一位置还要描述光朝哪些方向反射。

先把入射光投影到球谐基上。对每一个入射基函数 $B_i$，它照亮表面后产生的出射分布 $T_i(\omega_o)$ 也可以用一组基函数展开。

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

传输矩阵的第 $i$ 列，就是第 $i$ 个基光照产生的出射光系数。若入射和出射各保留 16 项，每个点每个颜色通道的传输数据就从 16 个数增加到 $16\times16$ 个数。渲染时先做矩阵与向量的乘法，再在观察方向求值。

<figure>
  <img src="/images/games202/07-rsm/p23-wavelet.png" width="1065" height="595" loading="lazy" alt="同一茶壶在低频球谐光照和小波光照下的阴影">
  <figcaption>茶壶下方的阴影有几条清晰的边缘。只保留低阶球谐时，这些方向变化被平滑掉了。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_07.pdf#page=23" target="_blank" rel="noopener noreferrer">第 7 讲 · p.23</a></figcaption>
</figure>

球谐基覆盖整个球面。窄小的光源、锐利的阴影需要很多高阶项。Haar 小波同时区分位置和尺度，可以把较大的系数保留下来，用更少的数据描述局部突变。无论用哪一种基，移动遮挡物或更换参与反射的材质，都可能改变预先算好的传输。

### 反射阴影图

考虑光源先照到墙上的 $q$，再从 $q$ 反射到地面上的 $p$。要算这一次间接反射，首先要找到受光的表面。光源视角下的深度图已经找到了这些点。把每个纹素覆盖的一小块表面看作一个次级光源，就得到 Reflective Shadow Maps（RSM）的思路。

<figure>
  <img src="/images/games202/07-rsm/p39-rsm.png" width="1015" height="315" loading="lazy" alt="反射阴影图中的深度、世界空间位置、法线和光通量四个缓冲">
  <figcaption>深度确定光源能看到的表面，位置和法线确定光照方向与距离，通量记录每个面片能反射多少光。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_07.pdf#page=39" target="_blank" rel="noopener noreferrer">第 7 讲 · p.39</a></figcaption>
</figure>

### 一个面片对接收点的贡献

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

<figure>
  <img src="/images/games202/07-rsm/p35-patch.png" width="470" height="390" loading="lazy" alt="微小面片在接收点张开的立体角和两端的夹角">
  <figcaption>一个余弦来自接收面的朝向，另一个来自发光面片的投影面积。任何一端背向另一端，贡献都为零。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_07.pdf#page=35" target="_blank" rel="noopener noreferrer">第 7 讲 · p.35</a></figcaption>
</figure>

这里 $\omega_{pq}$ 从 $p$ 指向 $q$，$V(p,q)$ 表示两点之间的可见性。为什么有些 RSM 公式的分母却是 $r^4$？令 $\mathbf d=q-p$，用 $[x]_+=\max(0,x)$ 表示截断。由于 $\mathbf d$ 的长度是 $r$，

$$
\frac{c_p c_q}{r^2}
=\frac{[\mathbf n_p\cdot\mathbf d]_+
       [\mathbf n_q\cdot(-\mathbf d)]_+}{r^4}.
$$

用位移向量代替单位方向后，两个点积各多出一个 $r$，恰好抵消分母里多出来的 $r^2$。[两种写法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=3)描述的是同一个几何关系。保持两端的夹角、通量和可见性不变，把距离增大到两倍，贡献降到原来的四分之一。

遍历整张 RSM 代价很高，可以在 $p$ 投到光源图上的位置附近多取一些样本，再按采样概率加权。这样更容易找到距离近、贡献大的面片。不过，光源图上紧挨着的屋檐和地面，在三维空间里可能相隔几米。

RSM 能保证光源看得见 $q$，却没有记录 $p$ 和 $q$ 之间是否有墙。直接省略 $V(p,q)$ 会让墙后的地面也收到这束光。每增加一个光源，还要处理相应的反射阴影图。

## 第 8 讲 · 实时全局光照（二）LPV、VXGI 与 SSAO

### LPV 在网格间传播光照

RSM 记录了哪些表面被光源照亮。若每个着色点都去遍历这些面片，相邻的两个点就会重复计算许多相近的入射光。Light Propagation Volumes（LPV）把场景划分成三维网格，让落在同一区域的点共享一份光照分布。

<figure>
  <img src="/images/games202/08-voxel-gi/p10-injection.png" width="380" height="385" loading="lazy" alt="虚拟光源根据所在位置注入规则三维网格，箭头表示发光方向">
  <figcaption>同一格里的虚拟光源可以合并，但还要保留光主要朝哪个方向传播。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=10" target="_blank" rel="noopener noreferrer">第 8 讲 · p.10</a></figcaption>
</figure>

1. **生成**。从光源视角的 RSM 取出受光面片，把它们当作虚拟光源。
2. **注入**。按位置把光源放进网格，叠加格内的方向分布，用零阶和一阶球谐的 4 个系数表示每个颜色通道。
3. **传播**。每个格子接收六个相邻格子穿过公共面的光，再把合并后的分布投影回球谐基。重复几轮，光就能传到更远的格子。
4. **着色**。在着色点附近查询并插值网格中的入射光，根据表面法线和材质计算间接光照。

光在空中穿过几个格子，仍然可以是从同一面墙反射出来的光。传播迭代次数控制能到达多远，和表面反射次数没有一一对应关系。

<figure>
  <img src="/images/games202/08-voxel-gi/p13-leaking.png" width="1025" height="365" loading="lazy" alt="LPV 与参考结果中屋檐背光面的明暗差异">
  <figcaption>屋檐薄于网格尺寸时，同一格可能跨过屋顶的两面，背光侧也取到了亮面的光照。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=13" target="_blank" rel="noopener noreferrer">第 8 讲 · p.13</a></figcaption>
</figure>

### VXGI 用锥体查询体素层级

Voxel Global Illumination（VXGI）先将场景体素化，建立由细到粗的层级。从光源出发，记录受光体素内的光照、法线分布等信息，再把细层的信息合并到粗层。

从相机可见的表面点出发，一个方向附近的一束光可以用锥体近似。设锥体半角为 $\beta$，距离顶点 $s$ 处的截面直径为

$$
d(s)=2s\tan\beta.
$$

<figure>
  <img src="/images/games202/08-voxel-gi/p20-cone.png" width="965" height="410" loading="lazy" alt="锥体离开着色点后逐渐变宽，查询的体素层级也逐渐变粗">
  <figcaption>靠近顶点时取小体素，走远后用大体素代表一片区域。越粗糙的材质使用越宽的反射锥。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=20" target="_blank" rel="noopener noreferrer">第 8 讲 · p.20</a></figcaption>
</figure>

沿锥体前进，按截面大小选择相近的体素层级，累积光照和不透明度。前面已经被挡住的部分，后面就少贡献一些。对有明显高光的表面，可以沿镜面反射方向追踪一个锥体。漫反射接收整个半球的光，需要用多个方向的锥体覆盖半球。

LPV 先把光传播到各处，再供着色点查询。VXGI 由着色点沿需要的方向主动查询。锥体张角不变时，距离加倍，截面直径也加倍，正好可以改查粗一级的体素。两种方法都受空间分辨率限制。若三个方向的网格间距都减半，均匀网格的格子数就要变成 8 倍。

### 环境光遮蔽的余弦权重

假设间接光从各方向照来时一样亮，记为 $L_a$，表面为反照率 $\rho$ 的漫反射材质。把与方向无关的部分移到积分外面，就有

$$
\begin{gathered}
A(p)=\frac{1}{\pi}\int_{\Omega^+}
V(p,\omega)\cos\theta\,\mathrm d\omega,\\
L_{\rm ind}(p)\approx\rho L_a A(p).
\end{gathered}
$$

这里用 $A$ 表示环境光的**可见比例**。半球上 $\cos\theta$ 的积分恰好为 $\pi$，完全敞开时 $A=1$。遮挡比例则是 $1-A$。

<figure>
  <img src="/images/games202/08-voxel-gi/p36-projected-angle.png" width="515" height="395" loading="lazy" alt="单位半球上的微小立体角投影到切平面形成面积元">
  <figcaption>投影后的面积元是 cos θ dω。整个半球投影成单位圆盘，面积为 π。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=36" target="_blank" rel="noopener noreferrer">第 8 讲 · p.36</a></figcaption>
</figure>

挡住头顶一小块天空，比挡住地平线附近同样大的立体角损失的光多。还可以从采样的角度看这个权重。若按 $p_\Omega(\omega)=\cos\theta/\pi$ 抽取方向，$A$ 就等于这些方向上 $V$ 的期望，直接统计可见样本的比例即可。若在半球上均匀抽取方向，采样密度为 $1/(2\pi)$，要把每次的可见性乘上 $2\cos\theta$ 再取平均。

### SSAO 与 HBAO

屏幕空间环境光遮蔽（SSAO）用相机的深度缓冲近似附近几何。先从当前像素的深度还原出位置，在周围有限半径内取样。把样本投回屏幕，如果样本比该处记录的表面更远，就把它当作可能被遮挡的样本。

<figure>
  <img src="/images/games202/08-voxel-gi/p42-depth-test.png" width="1025" height="305" loading="lazy" alt="三个局部采样球与深度缓冲形成的可见表面相交">
  <figcaption>深度缓冲只给出最前面一层。红线后方即使是空的，深度比较也可能把样本判成落在物体内部。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_08.pdf#page=42" target="_blank" rel="noopener noreferrer">第 8 讲 · p.42</a></figcaption>
</figure>

最早的球形采样连表面下方也采，平坦地面约有一半样本天然在表面内。知道法线后，可以把范围限制到上半球。HBAO 沿多个方位在深度图中寻找地平线，估计从切平面向上有多大角度被挡住，再合并各个方位的结果。

半径限制了能感知的遮挡距离。半径过大，前景很容易把实际相距很远的背景压暗，轮廓周围出现黑晕。样本太少时，可以随机旋转采样方向，把重复条纹变成噪声，再用保留深度边界的滤波降低噪声。

## 第 9 讲 · 实时全局光照（三）SSDO 与屏幕空间反射

### 被挡住的方向也可能有光

白色地面旁有一面受光的红墙。墙挡住了半边天空，地面的环境光减弱。同时，红墙把光反射到地面上，墙脚附近会略微发红。SSAO 用一个标量描述明暗，只能表现前一种变化。

Screen Space Directional Occlusion（SSDO）保留采样方向。从着色点往上半球中的某个方向看，如果附近没有遮挡，可以接收该方向的远处光照。如果先碰到另一块表面，就从已渲染的直接光照图中读取它的颜色，近似它反射回来的间接光。

<figure>
  <img src="/images/games202/09-screen-space/p14-directional.png" width="1045" height="370" loading="lazy" alt="环境光遮蔽与方向遮蔽在同一凹陷处计算光照，右图保留遮挡物反射的光">
  <figcaption>左图只保留从外部进入的光。右图把凹陷另一侧的受光表面也当成光源。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=14" target="_blank" rel="noopener noreferrer">第 9 讲 · p.14</a></figcaption>
</figure>

把方向分为可见集合 $\Omega_v$ 和被局部表面挡住的集合 $\Omega_b$，令 $W=f_r\cos\theta$，可以写成

$$
\begin{aligned}
L_o(p)&\approx \int_{\Omega_v}L_{\rm env}W\,\mathrm d\omega\\
&\quad+\int_{\Omega_b}L_o^{\rm dir}(q\to p)W\,\mathrm d\omega.
\end{aligned}
$$

相机拍到的是 $q$ 朝相机方向反射的光，实际需要的是它朝 $p$ 反射的光。漫反射表面上可以直接复用这份颜色，有高光时就未必合适。有限的采样半径也让 SSDO 主要表现近距离的间接光。

### SSR 在深度图上寻找反射交点

<figure>
  <img src="/images/games202/09-screen-space/p33-buffers.png" width="1105" height="610" loading="lazy" alt="将着色结果、法线和深度作为输入，计算屏幕空间反射后再合成">
  <figcaption>上排是已有的三个缓冲。右下只保留找到的反射颜色，左下是合成结果。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=33" target="_blank" rel="noopener noreferrer">第 9 讲 · p.33</a></figcaption>
</figure>

屏幕空间反射（Screen Space Reflection，SSR）从相机可见点 $p$ 出发，使用深度恢复位置，用法线和观察方向计算反射方向 $\mathbf r$。反射光线可写为 $p+t\mathbf r$。

沿光线取样，把每个样本投到屏幕上，比较光线和场景的深度。在三维空间里沿光线等距前进，投影到屏幕上的步长会变，近处可能一步跨过好几个像素，远处又在同一个像素里查了好几次。也可以沿[投影后的线段逐像素前进](https://jcgt.org/published/0003/04/04/paper-lowres.pdf#page=4)，再用透视校正还原经过每个像素时的深度范围。

**走到某个像素背后，就一定撞到了它吗？** 假设反射光线从深度 10 的墙前经过，光线深度一直在 5 附近。它经过一根深度为 2 的栏杆时，深度比较会突然从前方变成后方，可光线一直在栏杆后面，两者根本没有相交。

一种处理方法是给深度图中的表面假定一个有限厚度。以随距离增大的线性深度为例，表面占据 $[z_s,z_s+\delta]$，只有光线在该像素内经过的深度区间与它重叠，才算候选交点。$\delta$ 太小会漏掉交点，太大又会把薄栏杆当成厚墙。

### 用层次深度图跳过空区

假设深度随距离增大。将相邻 $2\times2$ 个深度的**最小值**写入上一层，反复合并，得到深度金字塔。粗层的一个值代表这块区域内离相机最近的表面。

<figure>
  <img src="/images/games202/09-screen-space/p37-hierarchy.png" width="1120" height="260" loading="lazy" alt="不同层级的最小深度包围同一段可见表面，红线表示待追踪的光线">
  <figcaption>红色线段完全位于这一块的最近深度之前时，可以一次跳过整块。无法排除相交时再查看更细的层级。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=37" target="_blank" rel="noopener noreferrer">第 9 讲 · p.37</a></figcaption>
</figure>

例如，光线穿过某个格子时，深度从 2 增加到 4。若格子里最近的表面深度为 5，整段光线都在表面前方，可以直接跳过。若四个深度分别为 3、7、7、7，平均值是 6，按平均值跳过就可能漏掉深度为 3 的栏杆。

**最小深度能排除一整块区域，却不能确认命中。** 栏杆可能在格子的左半边，光线从右半边穿过。遇到这种情况，要回到更细的层级继续查。

### 从镜面到粗糙反射

理想镜面只需沿一个反射方向查颜色。粗糙表面要在高光范围内采样多个方向。若方向 $\omega_j$ 按概率密度 $p_\Omega(\omega)$ 采样，沿该方向查到入射辐亮度 $L_j$，反射积分的估计为

$$
\hat L_o=\frac1N\sum_{j=1}^{N}
\frac{L_j\,f_r(\omega_j,\omega_o)\cos\theta_j}
     {p_\Omega(\omega_j)}.
$$

按 BRDF 重要性采样，更多光线会落在高光附近。除以采样密度是为了抵消某些方向被更频繁选中的影响。复用邻近像素的交点时，也要考虑样本原来是怎样生成的，以及它对当前点的贡献。

沿一条无遮挡的光线，辐亮度在真空中保持不变。命中点朝 $p$ 发出的辐亮度，就是 $p$ 从该方向接收的辐亮度。用屏幕颜色代替这个值时，仍要留意前面 SSDO 中提到的观察方向差异。RSM 里出现的 $1/r^2$ 来自面片面积到立体角的转换。这里已经按方向采样，若再除一次距离平方，远处的倒影就会无故变暗。

<figure>
  <img src="/images/games202/09-screen-space/p46-hidden.png" width="1120" height="635" loading="lazy" alt="前景物体挡住了相机视线，镜面反射中相应部分缺失">
  <figcaption>反射光线需要看到物体背后的区域，当前帧的深度和颜色缓冲里却没有它。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_09.pdf#page=46" target="_blank" rel="noopener noreferrer">第 9 讲 · p.46</a></figcaption>
</figure>

SSR 只能查询屏幕内、相机看得见的第一层表面。反射光线走出画面时，可以让结果在边缘逐渐淡出。缩小步长能改善交点精度，却无法恢复缓冲里缺失的几何。

## 第 10 讲 · 实时高质量着色（一）微表面模型与多次散射

### 哪些微表面能把光反射进眼睛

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

- **$D$ 决定朝向分布**。能把光送往观察者的微表面有多少，取决于朝向 $\mathbf h$ 的微表面面积密度。
- **$F$ 决定反射比例**。菲涅尔项用光线与微表面法线的夹角计算。沿水面看向远处时反射很强，低头看脚下时更容易看透水面。
- **$G$ 决定这条路径是否畅通**。光可能先被旁边的微表面挡住，也可能反射后出不来，分别称为 shadowing 和 masking。

以光从空气进入折射率约为 1.5 的玻璃为例，正入射时 $F_0=((1.5-1)/(1.5+1))^2=0.04$。代入第 5 讲的 Schlick 近似，入射方向与微表面法线夹角为 $60^\circ$ 时，反射率约为 $0.04+0.96(1-0.5)^5=0.07$。直到接近掠射时，反射率才会迅速升高。

<figure>
  <img src="/images/games202/10-microfacet/p21-masking.png" width="785" height="225" loading="lazy" alt="相邻微表面分别挡住入射和出射路径">
  <figcaption>掠射时更容易被相邻的峰挡住。常用的可分离 Smith 近似分别估计两段路径的可见比例，再取乘积。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_10.pdf#page=21" target="_blank" rel="noopener noreferrer">第 10 讲 · p.21</a></figcaption>
</figure>

### Beckmann 和 GGX

法线分布函数描述微表面法线的方向分布。将微表面投影到宏观切平面，投影面积之和要与宏观表面面积一致，因此归一化条件带有余弦权重。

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

<figure>
  <img src="/images/games202/10-microfacet/p18-ggx.png" width="1020" height="470" loading="lazy" alt="Beckmann 和 GGX 的法线分布曲线在峰值附近接近，尾部衰减不同">
  <figcaption>GGX 也叫 Trowbridge–Reitz 分布。看远离中心的两侧，橙色曲线的尾部更长。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_10.pdf#page=18" target="_blank" rel="noopener noreferrer">第 10 讲 · p.18</a></figcaption>
</figure>

把 $\theta_h=0$ 代进去，两种分布在正中央的值都是 $1/(\pi\alpha^2)$。当 $\alpha=0.2$ 时，峰值接近 8。**密度可以大于 1**，真正归一化的是带余弦权重的积分。往两侧看，Beckmann 的指数项衰减得更快，GGX 在远离高光中心的位置仍然保留了一圈较弱的反射。

### 一次反射丢掉的能量

先把 $F$ 设为 1，假设小镜子把入射能量全部反射出去。几何项 $G$ 去掉了反射后又撞到另一块微表面的路径。那些光还可以继续反射，经过两三次碰撞后离开表面。只计算一次反射，它们就从结果里消失了。

用 $\mu=\cos\theta$ 表示方向与宏观法线夹角的余弦。固定入射方向，将单次反射 BRDF 对整个出射半球积分，得到能一次离开的比例

$$
E(\mu_i)=\int_{\Omega^+}
f_{\rm ss}(\mathbf i,\mathbf o)\,\mu_o\,\mathrm d\omega_o.
$$

可以把一个完全反射、没有吸收的球放进各个方向都一样亮的白色环境里。无论朝哪里看，球面都该和背景一样亮。这就是白炉测试。只要算出来的球比背景暗，就有一部分能量没算进去。这里缺失的比例是 $1-E(\mu_i)$，表面越粗糙，通常越明显。

### Kulla–Conty 补偿

希望补偿项对入射、出射方向对称，可以先取 $[1-E(\mu_i)][1-E(\mu_o)]$。再选择一个归一化系数，让它对出射半球的积分恰好补足缺失的能量。记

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

<figure>
  <img src="/images/games202/10-microfacet/p29-furnace.png" width="970" height="495" loading="lazy" alt="不同粗糙度的无吸收材质在补偿多次反射之前和之后的结果">
  <figcaption>上排只算单次反射，越粗糙越暗。下排补回多次散射，右侧粗糙表面的变化最明显。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_10.pdf#page=29" target="_blank" rel="noopener noreferrer">第 10 讲 · p.29</a></figcaption>
</figure>

有颜色的金属会吸收一部分能量。沿用课上的近似，记 $\mu$ 为入射方向与微表面法线夹角的余弦，先对菲涅尔反射率取加权平均

$$
F_{\rm avg}=2\int_0^1 F(\mu)\,\mu\,\mathrm d\mu.
$$

每轮碰撞后，约有 $F_{\rm avg}E_{\rm avg}$ 的能量离开表面，$F_{\rm avg}(1-E_{\rm avg})$ 留在微表面之间，其余被吸收。下一轮只能从留下的那部分继续反射。把每轮离开的能量按等比级数相加，就得到课上用于修正 $f_{\rm ms}$ 的颜色系数

$$
C=\frac{F_{\rm avg}E_{\rm avg}}
{1-F_{\rm avg}(1-E_{\rm avg})}.
$$

分别对 RGB 三个通道计算，补回来的光就带有材质的颜色。令 $F_{\rm avg}=1$，只要 $E_{\rm avg}>0$，就有 $C=1$，回到无吸收的情形。

有些资料的分子会多一个 $F_{\rm avg}$。[作者在报告附录中](https://fpsunflower.github.io/ckulla/data/s2017_pbs_imageworks_slides_v2.pdf#page=138)把求和起点改到了第二次反射，并重新归一化。因为能一次离开的光已经计入 $f_{\rm ss}$，参与多次散射的光至少要经历两次反射。修订后的分子为 $F_{\rm avg}^2 E_{\rm avg}$，分母不变。

## 第 11 讲 · 实时高质量着色（二）Disney BRDF、LTC 与风格化渲染

### Disney Principled BRDF

微表面模型中的法线分布、遮蔽函数和菲涅尔项解释了光怎样反射。制作材质时，更常见的需求是让金属粗糙一点，或给漆面加一层清漆。Disney Principled BRDF 把这些外观变化组织成一组可以直接调节的参数。

<figure>
  <img src="/images/games202/11-shading/p15-parameters.png" width="720" height="565" loading="lazy" alt="Disney 材质球逐行展示不同参数从零到一的外观变化">
  <figcaption>每一行只改变一个参数。比较 roughness 和 metallic 两行，前者改变高光的分布，后者还会改变反射颜色和漫反射比例。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_11.pdf#page=15" target="_blank" rel="noopener noreferrer">第 11 讲 · p.15</a></figcaption>
</figure>

| 参数 | 主要控制的外观 |
| --- | --- |
| baseColor、metallic | 基础颜色，以及从非金属到金属时漫反射和镜面反射的分配 |
| roughness、anisotropic | 高光的宽度，以及沿两个切线方向拉伸的程度 |
| specular、specularTint | 非金属正入射反射的强度和着色 |
| subsurface | 漫反射中接近次表面散射的柔和外观 |
| sheen、sheenTint | 布料在掠射方向的柔光及其颜色 |
| clearcoat、clearcoatGloss | 表面额外一层清漆的强度和高光锐度 |

同样选红色作为 baseColor，给塑料球打白光，球身呈红色，镜面高光接近白色。把 metallic 调到 1，漫反射消失，镜面反射本身染上红色。此时只调 roughness，改变的是高光分布的宽窄。这里的参数描述外观，像 subsurface 这样的数值并不能直接换算成光在材料中传播的距离。

### LTC 计算多边形面光源

矩形灯照在光泽表面上，灯的每个位置都有不同的入射方向。固定观察方向，记多边形光源在单位球面上覆盖的区域为 $P$，把 $f_r\cos\theta_i$ 合并成方向函数 $K$。若光源亮度均匀且暂不考虑遮挡，

$$
L_o=L_e\int_P K(\omega_i)\,\mathrm d\omega_i.
$$

余弦分布在球面多边形上的积分有解析解。高光却可能很窄，偏离法线，甚至沿一个方向拉长。[Linearly Transformed Cosines](https://eheitzresearch.wordpress.com/415-2/)（LTC）用线性变换后的余弦分布去拟合这个高光形状。

<figure>
  <img src="/images/games202/11-shading/p08-ltc.png" width="545" height="255" loading="lazy" alt="球面上倾斜的反射分布和多边形光源一起经过逆变换">
  <figcaption>左图的高光倾斜且狭长。逆变换把它还原为右图的标准余弦分布，同时改变了光源覆盖的区域。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_11.pdf#page=8" target="_blank" rel="noopener noreferrer">第 11 讲 · p.8</a></figcaption>
</figure>

预计算时，按粗糙度和观察角度拟合变换矩阵 $M$ 与幅值 $a$。着色时，对光源顶点相对于着色点的方向做逆变换并归一化。

$$
\omega'=\frac{M^{-1}\omega}{\|M^{-1}\omega\|}.
$$

为什么只变换几个顶点，就能得到整个积分区域 $P'$？从着色点看，光源的一条直边和着色点确定一个平面。以着色点为原点，这个平面与单位球相交得到一个大圆，光源的边投影在这个大圆的一段弧上。可逆线性变换把过原点的平面变成另一个过原点的平面，重新归一化后，边依然是大圆弧。变换两端的方向就确定了变换后的边。

LTC 分布的定义已经计入了变换前后立体角的变化。把光源边界变换到 $P'$ 后，便可以对标准余弦分布积分。

$$
L_o\approx L_e\,a
\int_{P'}\frac{\max(0,\omega'_z)}{\pi}\,\mathrm d\omega'.
$$

将多边形裁到上半球后，可以沿边求和完成余弦积分。这里的主要近似来自用 LTC 拟合原来的 $K$。对拟合好的分布，换元和多边形积分本身都可以精确完成。若光源有一部分被挡住，还要另外求出可见范围。

### 非真实感渲染中的轮廓

非真实感渲染（NPR）常把轮廓、明暗和笔触分别处理。物体与背景的分界、模型开口的边界、表面折痕和材质交界，都可能需要描线。

| 方法 | 能画出的线 | 局限 |
| --- | --- | --- |
| 法线与视线点乘 | 将 $\mathbf n\cdot\mathbf v$ 接近 0 的区域压暗 | 线宽会随曲率变化，平面上的材质边界没有响应 |
| 扩张背面 | 先画正面，再把沿法线外扩的背面画成描边色 | 主要得到外轮廓，内部折痕可能缺失 |
| 屏幕空间边缘检测 | 用 Sobel 等算子检测颜色、深度或法线跳变 | 检测到的线取决于选了哪一张缓冲 |

例如一面墙上画了一条黑线，颜色图能检测到这条线，深度和法线却几乎不变。换成两块同色的板拼成直角，转折处的深度连续，法线会突然改变。选用哪张缓冲，决定了哪些线会被画出来。

<figure>
  <img src="/images/games202/11-shading/p31-outlines.png" width="1020" height="370" loading="lazy" alt="角色的法线图、灰度缓冲和边缘检测得到的轮廓线">
  <figcaption>相同深度的两个面仍可能有不同法线。把法线变化也纳入检测，可以找回一部分内部线条。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_11.pdf#page=31" target="_blank" rel="noopener noreferrer">第 11 讲 · p.31</a></figcaption>
</figure>

### 色块和笔触

在着色时对光照强度设阈值，可以让同一块材质只出现几个明暗层次。若对最终图像的颜色做量化，纹理、高光和阴影都会一起被分级。两者的差别在于分级发生在哪一步。

<figure>
  <img src="/images/games202/11-shading/p32-blocks.png" width="750" height="430" loading="lazy" alt="三个球分别展示连续明暗和分级后的明暗色块">
  <figcaption>把漫反射分成亮面和暗面，再单独给高光设阈值，就能控制每种色块的形状。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_11.pdf#page=32" target="_blank" rel="noopener noreferrer">第 11 讲 · p.32</a></figcaption>
</figure>

素描用笔触疏密表示明暗。Tonal Art Maps 预先准备不同笔触密度的纹理，每种密度都有自己的 Mipmap。表面的明暗决定用多密的笔触，屏幕上的投影大小决定使用哪一级纹理。相邻层尽量保留已有的笔画，亮度变化或相机拉远时，线条才不会整片跳动。

## 第 12 讲 · 实时光线追踪（一）重投影与时间累积

### 一个像素只有一条采样路径

光栅化可以先找到相机看见的第一个点 $p$。从 $p$ 向光源发一条阴影射线，判断直接光是否可见。再从 $p$ 采样一个反射方向，追踪到 $q$，在 $q$ 处向光源发射阴影射线，就能估计一条间接光路径的贡献。

一次路径采样可能需要好几条射线。每像素一个样本（1 SPP）意味着每个像素只有一次这样的随机估计。相邻两个像素虽然落在同一块墙面上，一个可能采到窗外的天空，另一个却只采到屋里昏暗的墙。

<figure>
  <img src="/images/games202/12-ray-tracing/p22-one-spp.png" width="1120" height="680" loading="lazy" alt="每像素一条采样路径时，窗边的室内场景呈现大量明暗噪点">
  <figcaption>同一块墙上出现了亮度相差很大的样本，暗部尤其难辨认。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_12.pdf#page=22" target="_blank" rel="noopener noreferrer">第 12 讲 · p.22</a></figcaption>
</figure>

<figure>
  <img src="/images/games202/12-ray-tracing/p23-denoised.png" width="1120" height="680" loading="lazy" alt="相同室内场景经过时空降噪后的结果">
  <figcaption>把历史帧和邻近像素提供的样本利用起来，可以在低采样率下恢复连续的光照。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_12.pdf#page=23" target="_blank" rel="noopener noreferrer">第 12 讲 · p.23</a></figcaption>
</figure>

### 重投影寻找同一个表面点

过去几帧也对这个场景做过采样。要复用它们，先得找到上一帧里对应的点。相机向右移动时，屏幕中心的像素可能从白墙移到了窗户，按原坐标混合就会把墙和窗户叠在一起。

<figure>
  <img src="/images/games202/12-ray-tracing/p18-reprojection.png" width="935" height="310" loading="lazy" alt="前后两帧中同一方块表面上的蓝点位于不同的屏幕坐标">
  <figcaption>从当前帧的点回到上一帧，两个屏幕位置之差给出了用于查找历史的运动向量。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_12.pdf#page=18" target="_blank" rel="noopener noreferrer">第 12 讲 · p.18</a></figcaption>
</figure>

几何缓冲（G-buffer）提供深度、法线、反照率等属性。若已存世界坐标，可以直接取出当前位置。若只有屏幕坐标和深度，则先还原标准化设备坐标，再用投影和观察矩阵的逆变换回到世界空间。

对于刚体，设当前帧世界坐标为 $X_t$，前后两帧的模型矩阵为 $M_{t-1}$、$M_t$。先回到模型空间，再变换到上一帧。

$$
X_{t-1}=M_{t-1}M_t^{-1}X_t.
$$

最后用上一帧的观察、投影矩阵和视口变换得到屏幕位置 $x'$。这里约定运动向量指向过去，即 $\mathbf m_t(x)=x'-x$。查历史时用 $x+\mathbf m_t(x)$。静止物体可以省去模型空间这一步，但仍要考虑相机的运动。

### 时间累积

记当前帧经过空间滤波的颜色为 $\bar C_t$，上一帧累积的结果为 $C_{t-1}$。在像素 $x$ 处，把重投影得到的历史颜色简记为 $H$。当历史有效时，

$$
\begin{aligned}
H&=C_{t-1}(x'),\\
C_t(x)&=\alpha\bar C_t(x)+(1-\alpha)H.
\end{aligned}
$$

取 $\alpha=0.1$，当前帧和前几帧的权重依次为 $0.1,0.09,0.081,\ldots$。若照明突然改变，经过 10 帧，变化前的颜色仍占 $0.9^{10}\approx35\%$。

**这 10% 的新样本能把噪声压低多少？** 假设场景静止，重投影完全准确，每帧的新估计相互独立，方差都为 $\sigma^2$。累积足够久后，记输出方差为 $s^2$。独立随机变量加权求和时，方差要乘权重的平方。

$$
\begin{aligned}
s^2&=\alpha^2\sigma^2+(1-\alpha)^2s^2,\\
s^2&=\frac{\alpha}{2-\alpha}\sigma^2.
\end{aligned}
$$

$\alpha=0.1$ 时得到 $s^2=\sigma^2/19$，相当于把 19 个独立样本等权平均。减小 $\alpha$ 可以继续压低方差，代价是旧颜色退得更慢。运动或光照变化打破了上面的假设，此时沿用历史反而会留下残影。

### 几何对应和光照变化

镜头切换、相机后退露出新的画面，或前景移开露出背景时，当前点在上一帧可能不可见。即使 $x'$ 恰好落在屏幕范围内，那里存的也可能是当时挡在前面的物体。

把上一帧的预测位置 $X_{t-1}$ 投影后，同时得到坐标 $x'$ 和预测深度。若预测的墙面深度是 8，上一帧在 $x'$ 处存的却是深度 3 的椅子，历史颜色就属于椅子。**这两个深度都要用上一帧的相机来计算。** 还可以配合法线和物体编号判断。对应失败时丢弃历史，暂时用更强的空间滤波抑制噪声。

<figure>
  <img src="/images/games202/12-ray-tracing/p33-lag.png" width="1020" height="310" loading="lazy" alt="光源移动时，栅栏影子在地面上产生滞后和脱离">
  <figcaption>左侧为参考阴影，右侧沿用地面的运动向量。地面没有动，影子却在移动。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_12.pdf#page=33" target="_blank" rel="noopener noreferrer">第 12 讲 · p.33</a></figcaption>
</figure>

同一个地面点也可能突然从亮处进入阴影。它的几何对应完全正确，过去的颜色却已经失效。限制历史颜色与当前邻域的偏差，可以减少残影。反射里移动的物体也有同样的问题，镜面本身的运动并不能描述倒影的运动。

## 第 13 讲 · 实时光线追踪（二）空间滤波、SVGF 与 RAE

### 从高斯滤波到联合双边滤波

对像素 $p$，把邻域 $N(p)$ 中的像素按权重平均，得到

$$
\hat C(p)=
\frac{\sum_{q\in N(p)}w(p,q)\,C(q)}
{\sum_{q\in N(p)}w(p,q)}.
$$

分母让权重和归一化。在一块颜色恒定的区域，即使窗口到了图像边缘、少了几个邻居，输出也应该和原来一样亮。

高斯滤波根据像素间的距离分配权重，距离越近权重越大。物体轮廓两侧的像素也紧挨着，一起平均会让前景颜色渗到背景。双边滤波再乘上一个颜色相似度。记像素距离为 $d_s=\|p-q\|$，颜色距离为 $d_c=\|C(p)-C(q)\|$。

$$
\begin{aligned}
w_s&=\exp\left(-\frac{d_s^2}{2\sigma_s^2}\right),\\
w_c&=\exp\left(-\frac{d_c^2}{2\sigma_c^2}\right),\\
w(p,q)&=w_s\,w_c.
\end{aligned}
$$

$\sigma_s$ 控制空间范围，$\sigma_c$ 控制能容忍的颜色差。在 1 SPP 下，颜色差很大也可能只是采样噪声。联合双边滤波可以引入更可靠的几何信息，让深度、法线等属性参与决定权重，被平均的仍然是光照值。

<figure>
  <img src="/images/games202/13-denoising/p17-guides.png" width="590" height="590" loading="lazy" alt="房间中的五个采样点分布在前后表面、转角和阴影两侧">
  <figcaption>A 和 B 的深度不同，B 和 C 的法线不同，D 和 E 的颜色不同。三种权重分别保护不同类型的边界。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_13.pdf#page=17" target="_blank" rel="noopener noreferrer">第 13 讲 · p.17</a></figcaption>
</figure>

### 扩大滤波范围

标准二维高斯核可以分解为 $G(x,y)=G_x(x)G_y(y)$。先横向滤波，再纵向滤波，每个像素的采样数从 $N^2$ 降为 $2N$。联合双边滤波的权重还依赖两点之间的属性差，一般无法这样精确分离。

另一种做法是固定核的大小，逐轮拉开采样点间距。À-trous 小波滤波每一轮都读上一轮的输出，用相同的 $5\times5$ 模板，采样间距依次为 $1,2,4,8,\ldots$ 个像素。

<figure>
  <img src="/images/games202/13-denoising/p23-atrous.png" width="910" height="335" loading="lazy" alt="三轮滤波的采样间距逐层加倍，下一轮复用上一轮已经滤过的结果">
  <figcaption>每次只读固定数量的邻居。前一轮已经汇集局部信息，下一轮可以跨得更远。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_13.pdf#page=23" target="_blank" rel="noopener noreferrer">第 13 讲 · p.23</a></figcaption>
</figure>

每轮模板向左右各伸出两个采样间距。三轮之后，水平方向最多能向两侧各延伸 $2(1+2+4)=14$ 个像素，竖直方向也一样。平均到每个输出像素，三轮共读 $3\times25=75$ 个样本，原图上能影响它的范围却达到 $29\times29$。这依赖于每一轮都读取上一轮的结果。直接在原图上以间距 4 采一次，中间的大部分像素就被跳过了。

### 异常值与历史颜色限制

某条路径恰好击中很亮的光源，贡献可能远高于邻域。直接滤波会把一个亮点扩散成一片亮斑。可以在局部窗口里估计均值 $\mu$ 和标准差 $\sigma$，把超出范围的样本移到最近的边界。

$$
C'=\operatorname{clamp}(C,\mu-k\sigma,\mu+k\sigma).
$$

在时间累积里，用当前帧邻域给出范围，限制的是重投影得到的历史颜色。$k$ 偏小，历史更容易被当前噪声带着走，真实高光也可能被压暗。$k$ 偏大，旧颜色会停留更久。

### SVGF 根据方差调节滤波

想象一块深浅两色的棋盘，只有一半落在阴影里。直接把相邻像素的最终颜色拿来平均，格子边界和阴影边界都可能被抹掉。对漫反射表面，颜色可以写成 $C=\rho E/\pi$。相邻两格的反照率 $\rho$ 不同，收到的辐照度 $E$ 却很可能接近。

[Spatiotemporal Variance-Guided Filtering](https://cg.ivd.kit.edu/publications/2017/svgf/svgf_preprint.pdf)（SVGF）把可见表面的反照率分离出来，分别对直接光和间接光降噪，最后再乘回反照率。这样相邻格子能共享对光照的估计，棋盘花纹仍由原纹理决定。

每帧用重投影累积亮度及其平方，由 $E[Y^2]-E[Y]^2$ 估计噪声方差。刚露出的区域历史很短，可以借助空间邻域估计方差。接下来的多轮 À-trous 滤波用三个量决定相邻像素之间的权重。

<figure>
  <img src="/images/games202/13-denoising/p06-svgf.png" width="920" height="395" loading="lazy" alt="同一画面由左至右展示低采样输入、重建图像和局部细节">
  <figcaption>暗部噪声和窗边的高频细节同时存在。控制哪些样本可以混合，比单纯扩大窗口更重要。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=6" target="_blank" rel="noopener noreferrer">第 14 讲 · p.6</a></figcaption>
</figure>

- **深度**。地面向远处倾斜，同一平面上的两点也会有明显深度差。用局部深度梯度估计沿切平面应有的变化，可以减轻误判。
- **法线**。常用 $\max(0,\mathbf n_p\cdot\mathbf n_q)^s$ 控制跨面的权重。宏观法线能反映表面转折，避免把法线贴图的每一道纹理都当成几何边界。
- **亮度**。用局部标准差衡量亮度差有多显著。在方差大的区域，同样的差别很可能来自噪声，可以多做平均。在方差小的区域，这个差别更可能是一条需要保留的边缘。

方差为 0.01 时，亮度差 0.1 刚好是一个标准差。方差降到 0.0001，同样的差别就达到十个标准差，继续平均很容易抹去边缘。原论文还把第一轮小波滤波的结果留给下一帧做时间累积。若每次都把最后一轮的大范围平滑结果送回去，同一片细节会被反复模糊。

### RAE 用循环状态保留历史

循环降噪自编码器（RAE）把带噪颜色和 G-buffer 一起送进网络。编码器汇集较大范围的上下文，解码器逐级恢复空间分辨率，跳跃连接保留浅层细节。循环卷积块把前几帧的特征传到当前帧，学习哪些信息值得保留、哪些应该遗忘。

<figure>
  <img src="/images/games202/13-denoising/p14-recurrent.png" width="870" height="310" loading="lazy" alt="降噪自编码器中的多尺度编码、循环连接和解码结构">
  <figcaption>上下层之间传递不同尺度的特征，循环状态沿时间传递。图中的输入还包括法线和反照率等辅助信息。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=14" target="_blank" rel="noopener noreferrer">第 14 讲 · p.14</a></figcaption>
</figure>

SVGF 的权重可以从深度、法线和方差直接检查。RAE 把时空信息的组合交给网络学习，效果还受训练数据和推理开销影响。两种方法都需要处理历史失效，否则运动区域仍会留下残影。

## 第 14 讲 · 实时渲染中的工业界技术

### 抗锯齿与时间超分辨率

斜边穿过一个像素，中心点只能给出覆盖或未覆盖两种答案。如果要估计它覆盖了多大面积，可以在像素内多取几个样本。不同抗锯齿方法的开销，主要取决于额外样本在哪一步产生，以及是否要重新着色。

| 方法 | 如何得到额外信息 | 主要代价或局限 |
| --- | --- | --- |
| SSAA | 在更高分辨率下渲染，再低通滤波、降采样 | 覆盖、深度和着色都要多算 |
| MSAA | 每像素做多次覆盖与深度测试，同一图元的样本通常共享着色结果 | 能改善几何边缘，高频着色仍可能闪烁 |
| FXAA、SMAA | 在最终图像上检测边缘，按局部形状混合颜色 | 原图里完全没有采到的细节很难恢复 |
| TAA | 每帧略微偏移投影，让同一像素在不同帧覆盖不同的子像素位置 | 依赖运动向量、重投影和历史有效性判断 |

<figure>
  <img src="/images/games202/14-rendering-pipeline/p20-subpixels.png" width="510" height="530" loading="lazy" alt="像素内部一个采样位置和多个子像素采样位置的覆盖效果">
  <figcaption>右侧在一个像素内获得更多覆盖信息。TAA 把获取这些样本的工作分散到连续多帧里。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=20" target="_blank" rel="noopener noreferrer">第 14 讲 · p.20</a></figcaption>
</figure>

假设一条静止的黑白边界穿过像素，四个子像素位置中有三个落在白色区域。每帧都采中心，重复四次仍然只有纯黑或纯白。让投影[每帧偏移一点](https://www.leiy.cc/publications/TAA/TAA_EG2020_Talk.pdf#page=7)，依次采这四个位置，等权平均后，估计白色区域占这个像素的 75%。**抖动提供新的采样位置，重投影把历次采样对齐。** 表面移动或被遮挡时，还得判断哪些历史值能继续用。

时间超分辨率也使用抖动和历史帧，但当前帧的渲染分辨率低于最终输出分辨率。例如从 540p 重建到 1080p，输出像素数变成四倍。历史有效的地方，前几帧从不同子像素位置采到的值能补充细节。新露出的区域没有这些样本，仅限制历史颜色的范围也无法确定四个像素各自的值。课上的 DLSS 2.0 用学习到的重建方法结合当前帧和历史信息，重建本身的耗时也要计入每帧开销。

### 先找可见表面，再计算光照

一个像素上可能先后画过地面、桌子和桌上的杯子，最后只看到杯子。如果光照计算很贵，先前为地面和桌子做的着色就白算了。

**深度预处理**先画一遍不透明几何，只更新深度。第二遍利用这份完整的深度缓冲，尽早排除被挡住的片元。**延迟着色**在几何阶段把可见表面的深度、法线和材质等信息写入 G-buffer，随后在屏幕空间统一计算光照。

假设 G-buffer 每像素占 16 字节，分辨率为 $1920\times1080$，一帧就有约 33 MB。每秒 60 帧，每帧完整写入和读出各一次，数据量就接近 4 GB/s。节省的着色计算要和这些读写一起考虑。

一个像素若被两块表面各覆盖一半，可以在两块表面各自着色后平均颜色。若先平均它们的深度和法线，可能凭空得到一个悬在半空、朝向也不对的表面。这也是延迟着色结合 MSAA 时需要区分不同表面样本的原因。

### 分块着色与分簇着色

即使只给可见像素着色，若每个像素都遍历场景中的所有灯，开销仍然随光源数增长。局部光源离得够远时贡献很小，可以按能够产生显著影响的范围筛选。

- **Tiled Shading** 把屏幕切成小块，例如 $32\times32$ 像素。为每块列出可能照到它的灯，块内像素只遍历这张表。
- **Clustered Shading** 再沿深度方向切分。近处的栏杆和远处的墙投到同一个屏幕块时，可以分别使用近处和远处的灯光列表。

<figure>
  <img src="/images/games202/14-rendering-pipeline/p32-clusters.png" width="390" height="340" loading="lazy" alt="相机视锥在屏幕方向和深度方向都被分割，局部光源只与部分小格相交">
  <figcaption>把沿视线延伸的一整列拆成多个深度区间，就能排除只照亮前景或只照亮背景的灯。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=32" target="_blank" rel="noopener noreferrer">第 14 讲 · p.32</a></figcaption>
</figure>

若可见像素数为 $P$，总光源数为 $N$，平均每簇保留 $k$ 盏灯，逐像素光照计算量就从约 $PN$ 降到 $Pk$。此外还需要构建和存储每簇的光源列表。

### 细节层次与级联阴影

同样大小的一块地面，靠近相机时可能铺满屏幕，远处却只占几个像素。一张固定分辨率的阴影图同时覆盖整片地面，近处的纹素就可能粗得能看见边界。

级联阴影图（Cascaded Shadow Maps，CSM）沿观察深度把视锥分成几段，每段从光源方向单独生成一张阴影图。近段覆盖的世界范围小，同样数量的纹素落得更密。远段用较低的空间精度覆盖更大的范围。

<figure>
  <img src="/images/games202/14-rendering-pipeline/p34-cascades.png" width="1050" height="575" loading="lazy" alt="左侧为不同分辨率的级联光照传播体，右侧为按相机视锥分段的阴影图">
  <figcaption>阴影图可以按观察距离分段，LPV 也可以在相机附近用细网格、远处用粗网格。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES202_Lecture_14.pdf#page=34" target="_blank" rel="noopener noreferrer">第 14 讲 · p.34</a></figcaption>
</figure>

相邻层级在交界处的采样密度不同，直接切换会让阴影突然变清楚或变模糊。常用做法是让两级保留一段重叠区域，在其中平滑过渡。几何细节层次（LoD）同样根据投影大小选择需要保留的三角形数量。

### 混合全局光照

一条反射光线从地板出发，可以先查屏幕深度。若在画面内找到可靠交点，就能复用已经算好的颜色。若光线越过屏幕边缘，或者需要查询被前景挡住的表面，就要转到三维场景里继续追踪。

近处可以用物体级的高分辨率距离场保留轮廓，远处改查覆盖整片场景的粗距离场。硬件光线追踪也可以对简化后的几何求交。变化较缓的漫反射间接光，还可以存进空间中的辐照度探针，着色时在附近探针之间插值。这样，高光反射保留了方向和交点信息，漫反射则能让邻近表面复用光照。

---
title: "GAMES101 学习笔记"
published: 2026-07-07
updated: 2026-12-27
description: "从几何变换、光栅化和着色到曲线曲面、光线追踪与光传输，再到相机成像、颜色和动画模拟。"
tags: [GAMES101]
toc: true
draft: true
---

[闫令琪 · GAMES101 现代计算机图形学入门 · 2020 年春季](https://sites.cs.ucsb.edu/~lingqi/teaching/games101.html)

## 第 1 讲 · 计算机图形学概述

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf)

### 图形学与计算机视觉

![模型到图像的箭头表示渲染，反向箭头表示从图像推断模型](/images/game101/01-overview/p36-model-image.png)
*从模型生成照片时，相机位置是已知量。拿到照片反推模型时，相机位置本身就可能需要估计。 [第 1 讲 · p.36](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=36)*

同一个问题，顺着算和倒过来算的难度差别很大。已知几何、材质、光照和相机，渲染得到一张图像。从图像反推场景时，光是区分一块深色究竟是地毯上的污渍还是桌脚的阴影，就可能需要再拍一张照片。

比如固定相机，把灯挪个位置。阴影会跟着移动，污渍仍在原处。对三维重建来说，这也解释了为什么控制拍摄条件有用。多拍的那张照片能排除第一张照片里同样说得通的某些解释。

[课上对三个方向的划分](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=36)，可以用给地毯换颜色来理解。

- 计算机视觉。先从照片里分割出地毯，估计它的形状和材质。
- 图像处理。选中照片里的地毯，调整这块区域的色相。
- 计算机图形学。修改模型的反射率，重新渲染场景。原来红地毯反射到白墙上的红光也会随之变化。

最后一点很容易忽略。即使墙的材质完全没变，它在照片里的颜色也可能变。这部分光从地毯反射到墙面，属于间接光照。

### 几何表示与采样

![Baskerville 的排印效果和字母 Q 的内外轮廓、端点与控制柄](/images/game101/01-overview/p23-type.png)
*看左边 Quick 里的 Q。右边用两条轮廓围出笔画，下面还有一段伸出去的尾巴。 [第 1 讲 · p.23](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=23)*

一个字母也涉及到图形学里两个不同的问题。字体文件里保存的是字形轮廓，屏幕上显示的是像素。把 Q 从 12 像素放大到 120 像素，如果保存了曲线，还能在新分辨率下重新算笔画对每个像素的覆盖率。直接放大小图就很难恢复尾巴的形状了。

反过来，即使有精确的曲线，显示也可能出错。尾巴窄到不足一个像素时，检查像素中心可能一个也没覆盖到。字母稍微移动一点，它又出现了。后面学光栅化时还会碰到这个问题。

### 光栅化、几何、光线追踪与动画

这门课分四部分。以一块边缘卷起的地毯为例。

- [光栅化](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=29)要找出地毯的三角形盖住了哪些像素。
- [几何](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=30)要描述卷起的边角。只在一块平面上换贴图，侧面看过去仍然是直的。
- [光线追踪](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=31)可以从墙脚找到地毯，再沿光路追到窗外的太阳。
- [动画与模拟](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=32)要算出下一帧里地毯的一角会落在哪里。

光栅化和光线追踪都能解决可见性问题。只考虑不透明物体，取屏幕上一个同时落在地毯和地板投影范围内的采样点。

| 从哪里开始 | 找到哪些候选 | 怎样选出看见的那一个 |
| --- | --- | --- |
| 从三角形开始 | 投影后盖住这个点的地毯和地板 | 比较它们在这里的深度 |
| 从采样点开始 | 相机射线与地毯和地板的交点 | 沿视线取最近的有效交点 |

相机、裁剪范围、采样位置和边界约定一致时，应当找到同一个表面。地毯能被相机看到，不代表它能直接晒到太阳。从地毯朝太阳的方向还要再判断一次可见性。

要让地毯动起来，可以指定几个时刻的形状，再插值得到中间帧。也可以给定材料参数、初始状态和外力，模拟它如何落下、碰到地板。这两种思路分别对应关键帧动画和物理模拟。

### 课上提到的应用

[游戏](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=9)里，60 FPS 意味着平均每帧只有 $1000/60\approx16.7$ 毫秒。静态场景的间接光照可以预先算好，不过地毯一旦搬走，白墙上可能还留着之前的红光。[电影和动画](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=11)的镜头可以事先确定，允许离线追踪更多光路，也可以对快门开启期间的多个时刻采样，得到运动模糊。

[VR](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=18) 需要为左右眼分别渲染，转头到画面更新之间的延迟也很重要。[AR](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=19) 还要估计真实场景里的相机姿态和物体位置。比如往房间里放一把虚拟椅子，地面和相机的相对位置没估准，手机一动，椅子就会在地面上滑。

[计算机辅助设计](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=15)里的圆弧可以用折线显示，检查零件配合时仍然要回到设计文件里精确的几何尺寸。[科学可视化](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=17)也要区分原始数据和显示方式。连续的温度场换一条有突变的色带，画面上就可能凭空多出一条分界线。

## 第 2 讲 · 向量与线性代数

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_02.pdf)

### 点与向量

设 $A=(1,2),B=(4,6)$，则 $\overrightarrow{AB}=B-A=(3,4)$。两个点一起平移，差不变。下一讲用齐次坐标表示平移，恰好要利用点和[向量](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_02.pdf#page=8)的这个区别。

再从 $B$ 走到 $C=(2,7)$，第二段位移是 $(-2,1)$。两段相加正好是从 $A$ 直接走到 $C$ 的位移 $(1,5)$。

$$
(B-A)+(C-B)=C-A
$$

把第二根箭头平移到 $A$ 出发，两根箭头合成的结果就是平行四边形的对角线。[三角形法则和平行四边形法则](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_02.pdf#page=10)算的是同一次加法。

### 点积与投影

两个非零向量的点积为

$$
\mathbf a\cdot\mathbf b
=\|\mathbf a\|\|\mathbf b\|\cos\theta
$$

这里有两个写法，一个用夹角，一个用坐标。把 $\mathbf a$ 和 $\mathbf b$ 的起点放在一起，用余弦定理算两个端点之间的距离，就能把它们联系起来。记 $a=\|\mathbf a\|,\ b=\|\mathbf b\|$。

$$
\begin{aligned}
\sum_i(a_i-b_i)^2
&=a^2+b^2-2\sum_i a_i b_i\\
&=a^2+b^2-2ab\cos\theta
\end{aligned}
$$

消掉相同的两项，得到[点积的坐标公式](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_02.pdf#page=15) $\sum_i a_i b_i=ab\cos\theta$。

点积的结果什么时候表示长度，什么时候表示角度的余弦？取 $\mathbf a=(3,4)^\top$，沿水平方向投影。

| 两个向量 | 点积 | 含义 |
| --- | --- | --- |
| $(3,4)$ 和 $(2,0)$ | $6$ | 带符号的投影长度还乘了轴向量的长度 $2$ |
| $(3,4)$ 和 $(1,0)$ | $3$ | 在单位轴上的带符号投影长度 |
| $(3/5,4/5)$ 和 $(1,0)$ | $3/5$ | 两个单位方向夹角的余弦 |

只判断锐角或钝角时看符号就够了。求投影向量要把长度乘回单位方向。令 $\mathbf e=\mathbf b/\|\mathbf b\|$，则 $(\mathbf a\cdot\mathbf e)\mathbf e$ 展开为

$$
\operatorname{proj}_{\mathbf b}\mathbf a
=\frac{\mathbf a\cdot\mathbf b}{\mathbf b\cdot\mathbf b}\mathbf b
$$

代入上面的 $\mathbf b=(2,0)$，投影为 $(3,0)$，剩下的 $(0,4)$ 恰好与 $\mathbf b$ 垂直。

[漫反射](#漫反射与入射角)中要把表面到光源的向量 $\mathbf l=L-P$ 拆成距离 $r=\|\mathbf l\|$ 和方向 $\hat{\mathbf l}=\mathbf l/r$。法线沿 $x$ 轴时，灯从相对位置 $(3,4)$ 移到 $(6,8)$，入射角的余弦一直是 $3/5$，距离却翻倍了。这里默认 $r>0$，零向量没有方向。

#### 镜面反射

这个分解还有一个用法。把 $\mathbf a=(3,4)$ 看成运动速度，墙面的单位法线沿 $x$ 轴，法向分量是 $(3,0)$，沿墙的分量是 $(0,4)$。假设墙面光滑、碰撞完全弹性，速度只需把法向分量反过来，变成 $(-3,4)$。

记单位法线为 $\mathbf n$。式子里的系数 2 可以分两次理解。减一次法向分量，速度只剩沿墙的部分。再减一次，就在反方向补回了等长的法向分量。

$$
\mathbf a'=\mathbf a-2(\mathbf a\cdot\mathbf n)\mathbf n.
$$

代入前面的数，反射前后长度都是 5。这里的 $\mathbf a$ 指向碰撞点，后面写光照公式若把入射方向定义成从表面指向光源，符号也要跟着调。

### 叉积与方向判断

$\|\mathbf a\times\mathbf b\|=\|\mathbf a\|\|\mathbf b\|\sin\theta$，正好是以 $\mathbf a$ 为底、$\|\mathbf b\|\sin\theta$ 为高的平行四边形面积。叉积垂直于这两个向量，按右手定则确定朝向。交换顺序会翻转方向，例如 $\mathbf e_x\times\mathbf e_y=\mathbf e_z$，$\mathbf e_y\times\mathbf e_x=-\mathbf e_z$。

取 $A=(0,0,0),B=(2,0,0),C=(0,3,0)$。两条边的叉积是 $(0,0,6)$，归一化得到朝 $+z$ 的法线，长度的一半给出面积 3。若把 B、C 的编号交换，三角形盖住的地方没变，法线却反了。以后遇到模型只有从里面才看得见，顶点绕序就是值得先检查的地方。

#### 边函数

![左图给出两个有向向量，右图的点 P 位于三角形 ABC 内](/images/game101/02-linear-algebra/p25-cross.png)
*从 A 走到 B，再到 C，最后回到 A。沿着三条有向边走，P 一直在左手边。 [第 2 讲 · p.25](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_02.pdf#page=25)*

在 $x$ 向右、$y$ 向上的平面中，把二维向量的第三个分量补成零。对有向边 $A\to B$ 和待测点 $P$，只取叉积的 $z$ 分量，得到一个带符号的数，叫作边函数。

$$
E_{AB}(P)=(\overrightarrow{AB}\times\overrightarrow{AP})_z
$$

写成坐标是 $E_{AB}(P)=(B_x-A_x)(P_y-A_y)-(B_y-A_y)(P_x-A_x)$。想不起符号时让 $A\to B$ 水平向右，第二项为零。$P$ 在上方时结果为正，正好在前进方向的左侧。转动整个图形不会改变这个带符号的面积。

沿同一绕序检查非退化三角形的三条边，三个值全正或全负，点就在内部。单个值为零只能说明共线，点还可能在边的延长线上。取绝对值再除以 2，就得到对应的小三角形面积，后面算[重心坐标](#重心坐标与面积比)还会用到这三个数。

#### 叉积的矩阵形式

叉积满足分配律，一般不满足结合律。固定左边的 $\mathbf a$，$\mathbf a\times\mathbf b$ 对 $\mathbf b$ 是线性变换，可以[写成矩阵](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_02.pdf#page=38)。

$$
[\mathbf a]_\times =
\begin{bmatrix}
0&-a_z&a_y\\
a_z&0&-a_x\\
-a_y&a_x&0
\end{bmatrix}
$$

于是 $\mathbf a\times\mathbf b=[\mathbf a]_\times\mathbf b$。把 $\mathbf b$ 换成 $\mathbf a$，三行都得到零。两条边平行时，三角形的面积也为零，靠它们就定不出唯一的法线。

### 正交单位基与坐标

给一块倾斜的三角形建[局部坐标系](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_02.pdf#page=27)，可以取第一条边的单位方向为 $\mathbf u$，把两条边叉乘并归一化得到 $\mathbf w$，最后取 $\mathbf v=\mathbf w\times\mathbf u$。这样 $\mathbf u\times\mathbf v=\mathbf w$。第二条边通常斜着走，直接把它归一化拿来当 $\mathbf v$，两根轴未必垂直。

![右手正交单位基的长度、两两点积和向量分解公式](/images/game101/02-linear-algebra/p28-orthonormal.png)
*最下面一行把同一个向量拆成三个方向的投影，再相加还原。 [第 2 讲 · p.28](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_02.pdf#page=28)*

设 $\mathbf u,\mathbf v,\mathbf w$ 是三根两两垂直的单位轴，$\mathbf p=x\mathbf u+y\mathbf v+z\mathbf w$。两边点乘 $\mathbf u$，后两项都为零，第一项只剩 $x$。

所以换到这组坐标轴下，只要做三次点积。向量的长度也能直接算成 $\sqrt{x^2+y^2+z^2}$。如果要换坐标的是一个**点**，还得先减去新坐标系的原点。[第 4 讲](#模型变换和视图变换)的视图矩阵就是这样来的。

例如把坐标轴逆时针转 $90^\circ$，新轴为 $\mathbf u=(0,1)$ 和 $\mathbf v=(-1,0)$。原向量 $(3,4)$ 在新坐标系里变成了 $(4,-3)$。换回去算，$4\mathbf u-3\mathbf v=(3,4)$。转动坐标轴和主动旋转向量，结果恰好差一个逆变换。

### 矩阵的行与列

矩阵乘向量时，沿着**行**看，每个输出分量都是一次点积。沿着**列**看，整个输出又是几列向量的加权和。若矩阵的两列是 $\mathbf u,\mathbf v$，就有

$$
[\,\mathbf u\ \mathbf v\,]
\begin{bmatrix}x\\y\end{bmatrix}=x\mathbf u+y\mathbf v
$$

把一组正交单位轴放在行里，可以读出一个向量在这组基下的坐标。把变换后的单位轴放在列里，则可以构造对应的线性变换。

例如矩阵的两列为 $(2,0)$ 和 $(1,1)$，作用在 $(3,4)$ 上。按列算是 $3(2,0)+4(1,1)=(10,4)$。按行算的第一个分量是 $2\times3+1\times4=10$，第二个分量是 4。

设 $B$ 把三维向量变成二维，$A$ 又把二维向量变成四维。先做 $B$ 再做 $A$，乘积的尺寸就是 $(4\times2)(2\times3)=4\times3$。第 $j$ 根基向量经过 $B$ 得到第 $j$ 列，再代入 $A$ 的第 $i$ 行，于是 $(AB)_{ij}=\sum_k A_{ik}B_{kj}$。这就是[矩阵乘法的行列规则](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_02.pdf#page=32)。

#### 转置与逆

先做 $B$ 再做 $A$，撤销时就得先撤销 $A$。对可逆方阵有 $(AB)^{-1}=B^{-1}A^{-1}$。转置也会反序，$(AB)^\top=B^\top A^\top$。

把正交单位基按列拼成方阵 $Q$，$Q^\top Q$ 的元素就是各列两两点积，所以 $Q^\top Q=I$，即 $Q^{-1}=Q^\top$。用 $Q$ 把局部坐标变到世界坐标，用 $Q^\top$ 就能变回来。

如果这几根轴不正交呢？

试试 $Q$ 的两列分别取 $(1,0)$ 和 $(1,1)$。向量 $(3,4)$ 在这组斜轴上明明是 $-1(1,0)+4(1,1)$，直接点积却得到 3 和 7。原因在于沿第二根轴走一步，在第一根轴上也投下了长度 1，读数里混入了另一根轴的贡献。

此时解方程 $Q\mathbf c=(3,4)^\top$ 仍能找回 $\mathbf c=(-1,4)^\top$。再把第二列改成 $(2,0)$，两根轴就落在同一条直线上，怎么组合都得不到竖直分量 4。平面被压成了线，矩阵的逆也就不存在了。

## 第 3 讲 · 二维和三维变换

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_03.pdf)

### 二维旋转矩阵

下面按列向量来写变换。旋转矩阵里两个 $\sin\theta$ 的符号很容易记反，画出旋转后的两根单位轴就能直接写出来。

- 第一列是 $(1,0)^\top$ 逆时针旋转 $\theta$ 后的坐标，即 $(\cos\theta,\sin\theta)^\top$。
- 第二列对应 $(0,1)^\top$。它的角度是 $\theta+90^\circ$，所以坐标为 $(-\sin\theta,\cos\theta)^\top$。

$$
R(\theta)=
\begin{bmatrix}
\cos\theta&-\sin\theta\\
\sin\theta&\cos\theta
\end{bmatrix}
$$

旋转后两根轴仍然相互垂直、长度为 1，故 $R^\top R=I$，$R^{-1}=R(-\theta)=R^\top$。对任意两个向量都有 $(R\mathbf a)^\top R\mathbf b=\mathbf a^\top\mathbf b$，因此长度和夹角都没变。

还是上一讲的 $(3,4)$。把箭头逆时针转 $90^\circ$，坐标轴留在原地，读数变成 $(-4,3)$。反过来，把纸上的坐标轴逆时针转 $90^\circ$，箭头留在原地，读数却是 $(4,-3)$。

第一种是 $R\mathbf p$，第二种是 $R^\top\mathbf p$。转动相机时，在相机看来整个房间向相反的方向转，就和第二种情况一样。

### 缩放、镜像与错切

把两个单位基分别代入新坐标，就能按上面的方法写出各自的矩阵。

| 变换 | 新坐标 | 几何效果 |
| --- | --- | --- |
| 缩放 | $(s_x x,s_y y)$ | 只把横向拉长一倍，圆变成椭圆 |
| 关于 $y$ 轴镜像 | $(-x,y)$ | 左右互换，绕序翻转 |
| 水平错切 | $(x+ky,y)$ | $x$ 轴上的点不动，越高的点横移越多 |

取单位正方形做[水平错切](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_03.pdf#page=16)。$k=1$ 时，下边两点不动，上边两点向右移 1。原来的竖边从 $(0,1)$ 变成 $(1,1)$，长度变成了 $\sqrt 2$，平行四边形的底和高却都还是 1。

用变换后两根基向量做一次二维叉积，可以一次读出面积和绕序。假设矩阵两列是 $(a,c)^\top$ 和 $(b,d)^\top$，结果就是 $ad-bc$，即行列式。

- 绝对值给出面积的缩放倍数。把横向放大 2 倍、纵向缩小到一半，面积不变，长度和夹角却可能改变。
- 负号表示绕序翻转。镜像保留长度，也会让逆时针的三个顶点变成顺时针。
- 若行列式为 0，两列落到同一条直线上或有一列消失。好几个原来的点变成同一点，变换没法唯一地倒回去。

### 齐次坐标与平移

任何线性变换都满足 $A\mathbf 0=\mathbf 0$。平移却能把原点送到别处。所以在原来的维数下，单靠一个矩阵乘法无法实现非零平移。

给坐标多加一维 $w$，让它决定平移项是否参与计算。线性变换 $A$ 和平移 $\mathbf t$ 就能写成同一个矩阵。

$$
\begin{bmatrix}
 A&\mathbf t\\
 \mathbf 0^\top&1
\end{bmatrix}
\begin{bmatrix}\mathbf x\\w\end{bmatrix}
=
\begin{bmatrix}A\mathbf x+w\mathbf t\\w\end{bmatrix}
$$

点取 $w=1$，位移向量取 $w=0$。两个点 $A,B$ 一起平移，位置都变了，但 $B-A$ 的最后一维恰好是 $1-1=0$，平移项会抵消。

拿[二维平移矩阵](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_03.pdf#page=25)左乘一列数。向右平移 3、向上平移 2，算出来的是

$$
\begin{bmatrix}
1&0&3\\
0&1&2\\
0&0&1
\end{bmatrix}
\begin{bmatrix}
x\\y\\w
\end{bmatrix}
=
\begin{bmatrix}
x+3w\\y+2w\\w
\end{bmatrix}.
$$

代入点 $(2,4,1)$ 得到 $(5,6,1)$。把同一个点写成 $(4,8,2)$ 再算，得到 $(10,12,2)$，除以 2 还是 $(5,6,1)$。代入方向 $(2,4,0)$ 则三项都不变。

一般地，$(x,y,z,w)$ 在 $w\ne0$ 时表示三维点 $(x/w,y/w,z/w)$。末位为零时没有对应的有限位置。下一讲推透视矩阵还要用到[这里的除法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_03.pdf#page=26)。

#### 两个点相加

![课件列出点和向量的加减，并在最后问两个点相加会得到什么](/images/game101/03-transformations/p26-homogeneous.png)
*两个点相减，末位是 0。一个点加一个向量，末位仍是 1。 [第 3 讲 · p.26](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_03.pdf#page=26)*

课件最后留了一个问题，两个点加起来是什么？先把两点都写成 $w=1$ 的形式。只看一维，$(2,1)+(6,1)=(8,2)$，除以最后一维得到 $(4,1)$，恰好是中点。换一种齐次尺度再相加，结果就可能变，所以这里的 $w=1$ 很重要。

通常直接用权重和为 1 的组合来表示点。比如线段插值

$$
P(t)=(1-t)A+tB,\quad 0\le t\le1
$$

如果 $A,B$ 一起平移 $\mathbf d$，$P$ 恰好平移 $(1-t)\mathbf d+t\mathbf d=\mathbf d$。同样，把仿射变换 $F(\mathbf p)=A\mathbf p+\mathbf t$ 代进去也有

$$
F((1-t)P+tQ)=(1-t)F(P)+tF(Q).
$$

所以先取中点再变换，和先变换再取中点，结果一样。仿射变换还保留平行关系，前提是直线没有退化成点。透视投影下就不一定了。

### 复合变换的顺序

![同一个钟面先平移再旋转，以及先旋转再平移的结果](/images/game101/03-transformations/p34-order.png)
*看钟面中心。上排平移出来的距离也跟着转了，下排最后一步始终水平向右。 [第 3 讲 · p.34](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_03.pdf#page=34)*

取点 $(1,0)$，向右平移 1，再绕原点逆时针转 $90^\circ$，得到 $(0,2)$。交换顺序，先转到 $(0,1)$ 再向右移，得到 $(1,1)$。

连乘 $TR\mathbf p$ 时，离点最近的 $R$ 先执行。矩阵乘法满足结合律，所以可以把一串变换预先乘好，再应用到每个顶点上。它一般不满足交换律，顺序要保留。

#### 绕指定点旋转

比如在俯视图里画一扇门，直接乘旋转矩阵会让门绕原点转。要绕合页 $\mathbf c$ 转，先把合页移到原点，旋转完再移回去。

$$
M=T(\mathbf c)\,R\,T(-\mathbf c)
$$

把[绕指定点旋转的三步](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_03.pdf#page=37)直接写在坐标上，就能看出最后那一列是什么。

$$
\begin{aligned}
\mathbf p'&=R(\mathbf p-\mathbf c)+\mathbf c\\
&=R\mathbf p+(\mathbf c-R\mathbf c).
\end{aligned}
$$

取 $\mathbf c=(2,1)$，逆时针转 $90^\circ$。此时 $R\mathbf c=(-1,2)$，平移列是 $(3,-1)$。把合页代回去，结果仍是 $(2,1)$。把门把手 $(3,1)$ 代进去，结果是 $(2,2)$。一个点检查旋转中心，另一个点检查方向。

#### 逆变换

先让物体在自己的坐标系里缩放，再旋转，最后放到世界里的某个位置，组合矩阵是 $M=TRS$。想在物体本地坐标里检查一个世界坐标点，就要先减去平移，再做反向旋转，最后把各轴的尺度除回去。

$$
M^{-1}=S^{-1}R^\top T^{-1}
$$

这里假定各轴的缩放系数都非零。还可以从 $\mathbf q=A\mathbf p+\mathbf t$ 直接解出 $\mathbf p=A^{-1}(\mathbf q-\mathbf t)$。逆矩阵的平移列应写成 $-A^{-1}\mathbf t$，只给原平移列加个负号会漏掉前面的逆变换。

### 三维仿射变换

在[三维齐次坐标](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_03.pdf#page=40)下，仍把变换后的三根单位轴 $\mathbf a,\mathbf b,\mathbf c$ 分别放在前三列，原点移到的位置 $\mathbf t$ 放在最后一列。对局部坐标 $(x,y,z)$，世界坐标为

$$
\mathbf p'=x\mathbf a+y\mathbf b+z\mathbf c+\mathbf t.
$$

门打开时，宽度方向跟着转，高度方向保持不动。把手相对门的局部坐标不用改，改的是门在世界坐标系里的姿态。

### Rodrigues 旋转公式

三维里绕一根轴转，需要知道轴上的一点 $\mathbf c$ 和单位方向 $\mathbf a$。光有方向还不够，过门中央和过合页的两根竖直轴方向相同，旋转效果却不一样。

从轴上的 $\mathbf c$ 指向待旋转点 $P$，得到向量 $\mathbf v=P-\mathbf c$。沿轴的分量保持不动，垂直于轴的分量在一个二维平面里旋转。如果点恰好在轴上，后一项就是零，点留在原处。

$$
\begin{aligned}
\mathbf v_\parallel&=(\mathbf a\cdot\mathbf v)\mathbf a\\
\mathbf v_\perp&=\mathbf v-\mathbf v_\parallel
\end{aligned}
$$

剩下的就是平面内的二维旋转。$\mathbf a$ 已经归一化，又和 $\mathbf v_\perp$ 垂直，所以 $\mathbf a\times\mathbf v_\perp$ 和 $\mathbf v_\perp$ 垂直且等长。沿着这两个方向写出旋转后的分量，再把轴向分量和轴上的参考点加回来。

$$
\begin{aligned}
P'={}&\mathbf c+\mathbf v_\parallel\\
 &+\mathbf v_\perp\cos\theta\\
 &+(\mathbf a\times\mathbf v_\perp)\sin\theta
\end{aligned}
$$

展开并利用 $\mathbf a\times\mathbf v_\parallel=0$，就得到[课件补充里的 Rodrigues 公式](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04_supp.pdf)的向量形式。

$$
P'=\mathbf c+\mathbf v\cos\theta
+(\mathbf a\times\mathbf v)\sin\theta
+\mathbf a(\mathbf a\cdot\mathbf v)(1-\cos\theta).
$$

让合页穿过 $(2,1,0)$ 并竖直朝上，把手在 $(3,1,1)$。相对合页的向量 $(1,0,1)$ 中，$(0,0,1)$ 沿轴不动，$(1,0,0)$ 正转 $90^\circ$ 后变成 $(0,1,0)$。加回合页的位置，把手落在 $(2,2,1)$。从上往下看，正好与刚才二维的结果一致。

## 第 4 讲 · 模型、视图与投影变换

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf) · [补充材料](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04_supp.pdf)

局部坐标经过 Model、View、Projection 三次变换，得到齐次裁剪坐标。按列向量写，最右边的矩阵先作用。

$$
\mathbf p_{\rm clip}=P\,V\,M\,\mathbf p_{\rm local}
$$

### 右手坐标系中的三维旋转

![课件把沿 x、y、z 轴的三个旋转矩阵排在一起，标出绕 y 轴时正弦项的符号](/images/game101/04-mvp/p8-rotations.png)
*先找出保持不动的那根轴，再看另两根轴按什么次序转动。 [第 4 讲 · p.8](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=8)*

绕 $y$ 轴旋转时，矩阵中两个正弦项的符号看起来与另外两组相反。按右手定则，绕 $z$ 轴正转 $90^\circ$ 时 $+x$ 转到 $+y$。把 $x,y,z$ 循环换位，绕 $x$ 轴时是 $+y$ 转到 $+z$，绕 $y$ 轴时就是 $+z$ 转到 $+x$。因此要把 **$(z,x)$** 按顺序代入[二维旋转矩阵](#二维旋转矩阵)，最后再把输出排回 $(x,y,z)$。

$$
\begin{aligned}
x'&=x\cos\theta+z\sin\theta\\
y'&=y\\
z'&=-x\sin\theta+z\cos\theta
\end{aligned}
$$

代入 $(0,0,1)$ 和 $90^\circ$，结果正好是 $(1,0,0)$。用[欧拉角](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=9)组合三个旋转时，还要约定旋转顺序。绕两条固定且互相垂直的轴各转 $90^\circ$，交换顺序，最后朝向就可能不同。

#### Rodrigues 公式的矩阵形式

上一讲把向量拆成平行与垂直于旋转轴的两部分。现在把那两个投影也写成矩阵。若轴的单位方向为 $\mathbf a$，沿轴投影就是 $P_\parallel=\mathbf a\mathbf a^\top$，垂直分量对应 $I-P_\parallel$。叉积会自动消去沿轴的部分，于是[课件中的 Rodrigues 矩阵](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=10)可以写成

$$
\begin{aligned}
R={}&P_\parallel+(I-P_\parallel)\cos\theta\\
&+[\mathbf a]_\times\sin\theta
\end{aligned}
$$

代入轴方向 $\mathbf a$，只有第一项起作用。代入垂直于轴的单位向量 $\mathbf u$，输出是 $\mathbf u\cos\theta+(\mathbf a\times\mathbf u)\sin\theta$，正好对应上一讲的平面旋转。

### 模型变换和视图变换

模型变换 $M$ 把物体从自己的局部坐标系放进世界。譬如一把椅子的原点在坐垫中心，先绕自身中心旋转，再搬到桌子旁。另一把椅子可以复用同一份顶点数据，只换一个 $M$。

视图变换 $V$ 把世界坐标换到相机坐标系。相机和物体一起向右平移一米，相对位置就没变。利用这一点，可以把相机移回原点，让它看向 $-z$，上方对齐 $+y$，场景中所有点也都做同样的变换。

[课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=13)用三个量描述相机。位置 $\mathbf e$，朝前的方向 $\mathbf g$，大致向上的方向 $\mathbf t$。先把 $\mathbf g$ 归一化，再构造向右、向上、向后的三根单位轴。

$$
\begin{aligned}
\mathbf r&=\frac{\mathbf g\times\mathbf t}{\|\mathbf g\times\mathbf t\|}\\
\mathbf u&=\mathbf r\times\mathbf g\\
\mathbf b&=-\mathbf g
\end{aligned}
$$

$\mathbf t$ 只需要提供大致朝上的参考。第二次叉积把其中沿视线的分量去掉了。若 $\mathbf t$ 和 $\mathbf g$ 平行，第一步叉乘就只能得到零向量。

这个特殊情况可以用手机来理解。镜头朝正上方对准天花板的一盏灯，原地转动手机。镜头的位置和视线都没变，照片里的门框却可以从左边转到上边。还差一个绕视线旋转的自由度，所以需要一根与视线不平行的参考轴。近乎平行时叉积很小，归一化也容易放大误差。

对世界中的点 $X$，先减去相机位置，再沿三根轴分别做投影。

$$
X_{\rm view}=
\begin{bmatrix}
\mathbf r^\top\\
\mathbf u^\top\\
\mathbf b^\top
\end{bmatrix}
(X-\mathbf e)
$$

相机位置 $\mathbf e$ 变换后落在原点。正前方的点 $X=\mathbf e+3\mathbf g$ 应当得到 $(0,0,-3)$。平时如果不确定前后轴的正负，代入这个点就能看出来。

![在课件的逆旋转矩阵中，相机的轴按列放置，转置得到视图旋转](/images/game101/04-mvp/p16-axes.png)
*左边按列放相机的轴，右边按行放。两者变换的方向正好相反。 [第 4 讲 · p.16](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=16)*

这里三根轴为什么按行放？试着按列拼出 $Q=[\,\mathbf r\ \mathbf u\ \mathbf b\,]$，让它乘 $(1,0,0)^\top$，得到世界坐标系里的 $\mathbf r$。所以 $Q$ 的作用是把相机坐标系里的方向变回世界方向。我们要的是逆变换 $Q^{-1}=Q^\top$。

$$
V=
\begin{bmatrix}
Q^\top&-Q^\top\mathbf e\\
\mathbf 0^\top&1
\end{bmatrix}
$$

先平移再旋转，所以最后一列是 $-Q^\top\mathbf e$，相机位置也要用新的坐标轴来表示。

例如相机在 $(2,0,0)$，朝 $-z$ 看，向上为 $+y$。世界点 $(3,0,-6)$ 相对相机是 $(1,0,-6)$。相机再向右移 1，点就从画面右侧移到了正中。

相机改变朝向时，只减位置就不够了。仍在 $(2,0,0)$，改成朝 $+x$ 看，头顶朝 $+y$。向右的轴为 $+z$，向后的轴为 $-x$。世界点 $(5,1,2)$ 相对相机的位移是 $(3,1,2)$，投到右、上、后三根轴，得到 $(2,1,-3)$。点在画面右上方，轴向深度为 3。

### 正交投影与标准立方体

![透视投影的投影线交于相机光心，正交投影的投影线互相平行](/images/game101/04-mvp/p20-rays.png)
*看红球和黄球在成像面上留下的圆。左图里远处的球更小，右图里两者一样大。 [第 4 讲 · p.20](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=20)*

我最初对两种投影的理解是，正交投影能看到一个长方体，透视投影能看到一个视锥台。更准确地说，是先选定投影线，再看它们围出了多大的取景范围。

正交投影中，投影线互相平行，垂直于成像面。沿视线往远处走，截面大小不变。透视投影中，所有投影线经过同一个光心，截面宽高随距离成比例变大。再用近、远两个平面去截，分别得到长方体和视锥台。

相机朝 $-z$ 看，水平方向的左、右边界记作 $l,r$，竖直方向的下、上边界记作 $b,t$。沿视线的坐标和距离符号相反。

| 位置 | 相机坐标的 $z$ | 到相机的轴向距离 |
| --- | ---: | ---: |
| 近平面 | $n$ | $N=-n$ |
| 远平面 | $f$ | $F=-f$ |
| 中间一点 | $z$ | $d=-z$ |

坐标满足 $f<n<0$，距离满足 $0<N<F$。例如正前方 3 个单位的点，$z=-3$，$d=3$。偏离光轴后，$d$ 仍是沿轴量的深度，通常小于点到相机的直线距离。

![一个偏离原点的长方体先平移到中心，再沿三轴缩放到标准立方体](/images/game101/04-mvp/p23-ortho.png)
*两次变换处理的是取景范围。每个顶点都跟着做同一套变换。 [第 4 讲 · p.23](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=23)*

看这张图时我最不理解的是，屏幕明明是长方形，为什么要先映射到正面是正方形的立方体里？而且最后显示出来是一张二维图，怎么还保留了 $z$？

先看深度。只想知道点画在哪里，正交投影可以直接取 $x,y$。但两个点如果投到了同一个位置，还需要 $z$ 来判断谁在前面。因此图中把**取景范围**统一到 $[-1,1]^3$，既保留位置也保留深度。三角形做完变换仍然是三角形。

只看 $x$，要让左端点落在 $-1$，右端点落在 $1$，减去中心再除以半宽就行。

$$
x_{\rm ndc}=\frac{x-(l+r)/2}{(r-l)/2}
$$

例如 $[2,6]$ 的中心是 4，半宽是 2。对 $y,z$ 做同样的[平移和缩放](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=23)，就得到

$$
\begin{aligned}
\mathbf c&=\tfrac12(l+r,\ b+t,\ f+n)^\top\\
s_x&=2/(r-l),\quad s_y=2/(t-b)\\
s_z&=2/(n-f)\\
M_{\rm ortho}
&=\operatorname{diag}(s_x,s_y,s_z,1)\,T(-\mathbf c)
\end{aligned}
$$

按这里的深度约定，右上近角 $(r,t,n)$ 正好变成 $(1,1,1)$，左下远角 $(l,b,f)$ 变成 $(-1,-1,-1)$。因为 $n>f$，第三项的分母写成 $n-f$。

![正交投影矩阵等于缩放矩阵乘以将长方体中心移到原点的平移矩阵](/images/game101/04-mvp/p24-ortho-matrix.png)
*从右往左读。按图里的深度约定，近平面映到 +1，远平面映到 −1。 [第 4 讲 · p.24](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=24)*

至于长宽比，要把[视口变换](#视口变换与屏幕宽高比)也算进去。把宽屏的取景范围归一化，横向确实会比纵向压缩得更多。之后用屏幕宽高分别缩放，只要取景范围和视口的宽高比匹配，原来的比例就恢复了。

### 透视投影与相似三角形

![原点、空间点与它在近平面上的投影共线，两个直角三角形相似](/images/game101/04-mvp/p30-similar.png)
*看图中两条竖线。它们的高度之比，等于各自到光心的轴向距离之比。 [第 4 讲 · p.30](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=30)*

设光心在原点，空间点为 $(x,y,z)$。从光心向这个点作射线，射线上各点的坐标可以写成 $s(x,y,z)$。它和近平面相交时 $sz=n$，所以 $s=n/z=N/d$。这就得到投影后的横纵坐标。

$$
x'=\frac{N}{d}x,\qquad y'=\frac{N}{d}y
$$

一根与成像面平行的尺子，沿视线移到两倍深处，在图上的长度就减半了。近大远小来自这个 $1/d$。还有一个容易忽略的后果。把 $(x,y,d)$ 同时放大一倍，横纵投影却完全不变。仅凭它在照片里的位置，分不出这个点在射线的哪一段。

#### 成像平面和近裁剪面

课件把点投到近平面上，成像平面一定要放在这里吗？

针孔模型里，在相机前方取一个距离为 $D$ 的虚拟成像平面，就能用 $x'=Dx/d$ 计算交点。近裁剪距离 $N$ 决定哪些点太近，需要裁掉。两者可以独立选取。推导时令 $D=N$，就能直接使用近平面的边界。实际相机的传感器在光心后方，形成倒像，虚拟平面放在前面方便按正立的图像推导。

取近平面距离 $N=1$、水平范围 $[-1,1]$，把相机空间里的点 $B=(3,-3,-6)$ 投到上面，横坐标为 $3/6=0.5$。把近平面距离改成 2，保持视场角不变，水平范围就变成 $[-2,2]$。投影的横坐标变成 1，除以半宽 2，归一化以后仍是 0.5。

可见固定视场角时，调整近平面不会改变保留下来的点在画面中的位置。变化的是裁剪范围和深度精度的分配。现实中的针孔成像关系本身也没有规定超过某个距离就看不见。

### 从视锥台到标准立方体

算出 $x',y'$ 以后，二维位置已经确定了。那为什么课件里还要先把视锥台压成长方体，再做一遍正交投影？

![视锥台的四条侧棱经过变换后变为长方体的平行棱](/images/game101/04-mvp/p29-frustum.png)
*近平面上的点不动，越远的截面横向和纵向收得越多。同一条视线上的点有了相同的横纵坐标。 [第 4 讲 · p.29](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=29)*

深度为 $d$ 的截面宽高都是近平面的 $d/N$ 倍，乘上 $N/d$ 恰好和近平面一样大。把截面按深度排起来，就得到图里的长方体。这样能复用正交投影的归一化步骤，后面也可以用统一的边界做裁剪。记这一步为 $S$，再乘上正交投影矩阵。实际计算时两步可以合成一个矩阵。

$$
M_{\rm persp}=M_{\rm ortho}\,S
$$

#### 透视矩阵的第三行

相似三角形要求除法后的前两项为 $nx/z,ny/z$。让 $S$ 先输出 $nx,ny$，把 $z$ 放到第四项 $w$，最后一起除。

能不能让每一点的深度都保持不变？如果除以 $z$ 之后还希望得到 $z$，第三项就得先算出 $z^2$。一个固定的矩阵乘以 $(x,y,z,1)^\top$ 做不到这一点。同一截面上的点还应当等深，第三项与 $x,y$ 无关，剩下的选择就是 $az+b$。

$$
S=\begin{bmatrix}
n&0&0&0\\
0&n&0&0\\
0&0&a&b\\
0&0&1&0
\end{bmatrix}
$$

齐次除法后 $z'=(az+b)/z$，只要求近、远两个截面的深度保持原值，就有

$$
\begin{aligned}
an+b&=n^2\\
af+b&=f^2
\end{aligned}
\quad\Rightarrow\quad
\begin{aligned}
a&=n+f\\
b&=-nf
\end{aligned}
$$

[解出第三行](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=36)后得到 $z'=n+f-nf/z$。两个端点保住了，中间各层的间距发生了变化。

### 透视投影下的深度

取 $n=-1,f=-9$，让一点从相机前方 1 个单位移动到 9 个单位。代入 $z=-d$，有 $z'=-10+9/d$。再按上面的正交投影做归一化，$z_{\rm ndc}=(z'+5)/4$。

| 轴向距离 $d$ | 1 | 2 | 3 | 6 | 9 |
| --- | ---: | ---: | ---: | ---: | ---: |
| $z_{\rm ndc}$ | 1 | −0.125 | −0.5 | −0.875 | −1 |

从 1 走到 2 就用掉超过一半的归一化深度范围，从 6 走到 9 却只用掉 0.125。深度缓冲精度有限时，远处两个靠得很近的面可能存成同一个深度值，画面上就容易出现闪烁。

#### 把远平面推到无穷远

远平面在无穷远处时，怎么还能把整个视锥映射到有限的立方体里？把 $n=-N,f=-F,z=-d$ 代回正交归一化的深度公式，先写出一般情况。

$$
z_{\rm ndc}
=\frac{2NF/d-(F+N)}{F-N}.
$$

分子分母同除以 $F$，再取极限。

$$
\lim_{F\to\infty}z_{\rm ndc}=\frac{2N}{d}-1.
$$

近平面 $d=N$ 仍映到 1，所有有限的 $d\ge N$ 都落在 $(-1,1]$。$-1$ 只在趋向无穷远时逼近。之所以能容下无限长的距离，是因为映射的量和 $1/d$ 成线性关系。反过来看，$d=0$ 处的投影没有定义，这也是近平面要和光心隔开一段距离的原因。

#### 从深度值恢复距离

对有限的 $F$，反解上面的式子可得

$$
d=\frac{2NF}{F+N+(F-N)z_{\rm ndc}}
$$

继续用 $N=1,F=9$。归一化深度的中点 $z_{\rm ndc}=0$ 对应 $d=1.8$，离近远平面距离的算术平均 5 还很远。要估计两块表面在空间里相隔几米，得先对各自的深度做这个逆变换。若缓冲存的是经过区间映射的值，记得先还原成这里用的 NDC 约定。

### 齐次裁剪与透视除法

上面为了推导，已经写出了除以 $w$ 的结果。实际顺序是先在齐次裁剪空间裁掉视野外的部分，再让保留下来的顶点除以 $w$，得到归一化设备坐标（NDC）。到这一步可见范围才变成标准立方体。

课件推导选了 $w=z$，眼前的点有 $w<0$。在要求眼前 $w>0$ 的图形管线里，可以将上面的 $S$ 整体乘以 $-1$，改用 $w=-z$。四个分量一起变号，除法后的结果不变。近远端各映到哪个深度值，还要另看具体约定。

用 $w>0$、三轴都映到 $[-1,1]$ 的约定，检查 $x_c/w\le 1$ 可以提前写成 $x_c\le w$。其余五个面同理，合起来就是

$$
-w\le x_c,y_c,z_c\le w
$$

假设一条边的两端分别满足 $x_c-w=-2$ 和 $x_c-w=1$。沿齐次坐标连线走比例 $t$，右边界处有 $-2(1-t)+t=0$，解得 $t=2/3$。用这个比例生成交点，也插值交点携带的属性。若三角形只有一个顶点越过该平面，留下来的部分通常是四边形，还能拆成两个三角形继续画。等到除完才裁，穿过相机所在平面的边可能已经遇到 $w=0$，甚至把身后的点翻到眼前。

#### 一个顶点的完整变换

把前面几步连起来。设门把手在模型里的坐标为 $(1,0,0)$，模型整体平移 $(4,-3,-6)$。相机位于 $(2,0,0)$，朝 $-z$ 看，向上为 $+y$。所以把手的世界坐标为 $(5,-3,-6)$，相机坐标就是前面的 $B=(3,-3,-6)$。

继续取 $N=1,F=9$，近平面范围是 $[-1,1]^2$。用眼前 $w>0$、近端映到 $+1$ 的约定。把横纵坐标和上面推导的深度放在一起，写成一个矩阵。

$$
P=
\begin{bmatrix}
1&0&0&0\\
0&1&0&0\\
0&0&5/4&9/4\\
0&0&-1&0
\end{bmatrix}
$$

最后一行先存下 $-z=d$。第三行给出 $5z/4+9/4$，除以 $d$ 就是 $-5/4+9/(4d)$。代入 $d=1,9$，可以分别验出 $+1,-1$。

| 步骤 | 把手的位置 |
| --- | --- |
| 乘投影矩阵 $P$ | $(3,-3,-21/4,6)$ |
| 检查裁剪范围 | 前三个数都在 $[-6,6]$ 内 |
| 前三项除以 6 | $(0.5,-0.5,-0.875)$ |

此时知道把手在画面右下方，沿光轴比近平面远了 5 个单位。$(0.5,-0.5)$ 还没有像素单位，下一讲用同一个点算屏幕坐标。

## 第 5 讲 · 光栅化（三角形的离散化）

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf)

### 视场角与焦距

沿光轴把对称视锥台分成上下两半。设垂直视场角为 $\theta_y$，近平面距离为 $N$，宽高比 $a=W/H$。在上半边的直角三角形里，对边是近平面的半高 $t$，邻边为 $N$，所以

$$
\begin{aligned}
t&=N\tan(\theta_y/2),& b&=-t\\
r&=at,& l&=-r
\end{aligned}
$$

对方形像素，$\tan(\theta_x/2)=a\tan(\theta_y/2)$。宽高比为 $2:1$ 时，变成两倍的是半角的正切。比如垂直视场角 $90^\circ$，水平视场角约为 $127^\circ$，直接把角度乘 2 会得到 $180^\circ$。

把近平面上的 $y'=Ny/d$ 除以半高 $t$，再乘屏幕半高 $H/2$，就得到投影点相对屏幕中心的纵向偏移。这里 $N$ 恰好被消掉了。

$$
\begin{aligned}
y_s-H/2&=f_y\,y/d\\
f_y&=\frac{H}{2\tan(\theta_y/2)}
\end{aligned}
$$

$f_y$ 就是以像素为单位的焦距。图像高 900 像素、垂直视场角 $90^\circ$ 时，$f_y=450$。一个点比光轴高 1 米，轴向距离 5 米，投影就比画面中心高 90 像素。收窄视场角，$f_y$ 变大，物体在画面中也会变大。

### 视口变换与屏幕宽高比

屏幕左下角为原点，$x$ 向右、$y$ 向上。将 NDC 两个坐标分别从 $[-1,1]$ 映到 $[0,W]$ 和 $[0,H]$。

$$
\begin{aligned}
x_s&=\tfrac W2(x_{\rm ndc}+1)\\
y_s&=\tfrac H2(y_{\rm ndc}+1)
\end{aligned}
$$

![视口矩阵分别用宽和高的一半缩放和移动横纵坐标](/images/game101/05-rasterization/p11-viewport.png)
*第三行把深度原样传下去。屏幕的分辨率到这一步才直接出现在矩阵里。 [第 5 讲 · p.11](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=11)*

上次想到宽屏变成标准立方体，担心再显示出来图像会变形。把相机空间到屏幕空间的两步缩放乘起来就很清楚了。对同一深度，横纵方向上每单位投影长度对应的像素数分别为 $W/(2r)$ 和 $H/(2t)$。只要 $r/t=W/H$，两个比例就相等。

例如屏幕分辨率为 $1600\times900$。若投影窗口的宽高比也是 $16:9$，一个正对相机的圆在 NDC 中的横纵半径可以分别为 0.09 和 0.16。视口变换后，横向半径是 $800\times0.09=72$ 像素，纵向半径是 $450\times0.16=72$ 像素，屏幕上看到的仍然是圆。

### 像素与帧缓冲

[矢量显示](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=17)可以让亮点沿指定路径画线。[光栅式显像管](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=20)按固定的扫描线逐行显示，画同一条斜线就得先算出每一行该亮哪些位置。

[帧缓冲区](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=21)里的颜色缓冲可以看成一张二维表。[LCD](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=23) 用液晶和偏振片控制背光通过量，[LED 阵列](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=24)直接调节发光强度，[电子墨水屏](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=25)用带电颗粒改变反射的光。后面分析采样时统一把[像素近似成颜色均匀的小方格](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=48)。

例如一张 $1920\times1080$ 的图，每像素 RGBA 四个通道各占 1 字节，仅一张颜色缓冲就要 $8\,294\,400$ 字节，约 7.91 MiB。内存若从图像顶部开始排，左下角为原点的整数行号 $j$ 对应数组的第 $H-1-j$ 行。颠倒行序只换了存储位置，判断三角形的正反时仍要认清使用的是哪套坐标轴。

### 三角形光栅化

视口变换给出的是连续坐标，帧缓冲却按整数索引。光栅化要找出三角形覆盖了哪些采样位置。

取一块 $8\times8$ 的屏幕，竖直视场角 $90^\circ$，近平面和远平面到相机的距离为 $N=1,F=9$。近平面横纵范围都是 $[-1,1]$，因此 $x_{\rm ndc}=x/d$，$y_{\rm ndc}=y/d$。一块向远处倾斜的三角形投影如下。

| 顶点 | 相机坐标 | 屏幕坐标 |
| --- | --- | --- |
| A | $(-1,-1,-2)$ | $(2,2)$ |
| B | $(3,-3,-6)$ | $(6,2)$ |
| C | $(-1,1,-2)$ | $(2,6)$ |

B 就是上讲最后的门把手。把它的 NDC 坐标 $(0.5,-0.5)$ 代入视口变换，得到 $(6,2)$。A 和 B 的相机坐标高度分别为 $-1$ 和 $-3$，但 $y/d$ 相同，投影后在同一条水平线上。

$(6,2)$ 是四个像素的公共角点。可见算出顶点坐标和决定哪些像素填色是两件事。顶点如果带有小数，也应当保留到覆盖测试，提前取整会改变三角形。

![四列三行的像素网格，黑点在每个像素的中心](/images/game101/05-rasterization/p9-centers.png)
*蓝色像素的索引是 (2, 1)，中心坐标是 (2.5, 1.5)。图里的小网格只用来说明坐标约定。 [第 5 讲 · p.9](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=9)*

按从零开始的索引，像素 $(3,3)$ 覆盖 $[3,4]\times[3,4]$。如果每个像素只采一次，通常就在中心 $p=(3.5,3.5)$ 采样。屏幕右边界是 8，最后一列的索引却是 7，中心在 7.5。

#### 用边函数判断覆盖

三个不共线的点确定一个平面，围成的三角形又是凸的，用三条边就能判断内外。课件用[指示函数](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=38) $I(x,y)$ 表示覆盖，内部取 1，外部取 0。边界另作约定。

中心采样做的事可以写成 $I[i,j]=I(i+0.5,j+0.5)$。方括号里是用来访问帧缓冲的整数索引，圆括号里才是拿去做几何判断的坐标。

把刚才的 $p$ 代入[第 2 讲](#叉积与方向判断)的边函数。先看底边，$B-A=(4,0)$，$p-A=(1.5,1.5)$，所以 $E_{AB}=4\times1.5=6$。三条边算完是

$$
(E_{AB},E_{BC},E_{CA})=(6,4,6)
$$

三个值都为正，中心落在三角形内。这里算出的 6、4、6 还可以顺手验一次。它们的和是 16，除以 2 得到 8，正是底 4、高 4 的大三角形面积。[第 9 讲](#重心坐标与面积比)要用这些小三角形的面积求插值权重。

#### 共享边与左上填充规则

![两个三角形共享一条边，黑色采样点恰好落在共享边上](/images/game101/05-rasterization/p42-edge.png)
*共享边上的采样点只应计入其中一个三角形，两个三角形需要采用一致的边界规则。 [第 5 讲 · p.42](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=42)*

往右挪一个像素，中心变成 $(4.5,3.5)$，刚好在 $x+y=8$ 这条斜边上。补一个顶点 $D=(6,6)$，让 $ABC$ 和 $BDC$ 拼成正方形。两边都不收，可能留缝。两边都收，混合颜色时就可能画两遍。

一种常见的约定是[左上填充规则](https://learn.microsoft.com/en-us/windows/win32/direct3d11/d3d10-graphics-programming-guide-rasterizer-stage-rules)。非水平边看它是不是三角形的左边界，水平边看它是不是上边界。拿水平线 $y=3.5$ 切这两个三角形。

- $ABC$ 的截线从 $x=2$ 到 $x=4.5$。斜边是右端，不收。
- $BDC$ 的截线从 $x=4.5$ 到 $x=6$。斜边是左端，收下。

屏幕上 $y$ 向上、顶点逆时针排列时，沿边走，向下走的是左边界，水平向左走的是上边界。若把图像的第 0 行放在上面，照搬这个方向判断就会出错。

#### 屏幕包围盒

![蓝色包围盒框住三角形，盒内红点是被覆盖的采样点](/images/game101/05-rasterization/p43-box.png)
*只遍历包围盒和屏幕相交的部分，再逐点检查三条边。 [第 5 讲 · p.43](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=43)*

这个三角形的屏幕包围盒是 $[2,6]\times[2,6]$。横纵方向各有 2.5、3.5、4.5、5.5 四个像素中心，检查 16 个点就够了。若遍历整个屏幕，要检查 64 个点。包围盒负责快速排除，边函数负责最后的判断。

顶点落在小数位置时，也可以直接求索引范围。要求中心在 $[x_{\min},x_{\max}]$ 里，就有

$$
\begin{aligned}
i_{\min}&=\lceil x_{\min}-0.5\rceil,\\
i_{\max}&=\lfloor x_{\max}-0.5\rfloor.
\end{aligned}
$$

再把范围和 $[0,W-1]$ 取交集。若改用一个像素内的多个采样点，就得按这些点各自的偏移量来算，不能只拿中心排除候选。

#### 增量计算边函数

先把一条边的水平、竖直跨度写成 $\Delta x,\Delta y$。在像素中心 $(x,y)$ 算过一次边函数 $E$ 以后，横着或竖着走一格，只有一项会变。

$$
\begin{aligned}
E(x+1,y)&=E(x,y)-\Delta y\\
E(x,y+1)&=E(x,y)+\Delta x
\end{aligned}
$$

例如斜边 $BC$ 的跨度是 $(-4,4)$。从 $(3.5,3.5)$ 向右走，$E_{BC}$ 依次是 $4,0,-4$，正好经历内部、边界和外部。这样可以在包围盒左下角先求一次值，后面大部分工作只需要加法和符号判断。[逐像素更新的实现](https://fgiesen.wordpress.com/2013/02/10/optimizing-the-basic-rasterizer/)也可以一次算相邻的多个位置。

再看[课件中细长的三角形](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=44)。若它从屏幕左下斜跨到右上，面积很小，包围盒却几乎覆盖全屏。另一种遍历方法是让水平扫描线穿过三角形，找到左右两个交点，只走它们之间的像素。扫到中间那个顶点时，其中一条边要换掉。这样少测了大片空白区域，但每行的起止位置都要单独处理。

### 点采样与面积覆盖

上面两个三角形恰好拼成 $4\times4$ 的正方形，面积各为 8。按左上规则从下往上数，$ABC$ 每行覆盖的中心依次有 3、2、1、0 个，共 6 个。$BDC$ 分到了另外 10 个。面积明明一样，怎么差了 4 格？

斜边切过的 4 个像素各有一半面积属于 $ABC$，但它们的中心都按约定分给了 $BDC$。如果算覆盖面积，$ABC$ 就是 $6+4\times0.5=8$。左上规则解决了共享边重复绘制的问题，单个采样点仍然很难代表整个像素。

![课件中一条底边略微倾斜的红色三角形](/images/game101/05-rasterization/p51-original.png)
*课件中的另一个三角形。沿着最下面的斜边看，高度一直在缓慢改变。 [第 5 讲 · p.51](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=51)*
![按中心采样显示图像，三角形的斜边呈阶梯状](/images/game101/05-rasterization/p52-raster.png)
*在格子中心只取 0 或 1，显示时整格都用这个值，斜边成了台阶。 [第 5 讲 · p.52](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=52)*

## 第 6 讲 · 光栅化（反走样与深度测试）

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf)

### 走样与采样频率

上一讲斜边经过像素 $(4,3)$ 的中心，覆盖面积恰好是一半。让三角形稍微移动一点，覆盖面积变化很小，中心的判断结果却能直接从 0 跳到 1。一排像素同时发生这种跳变，静止时看是锯齿，动起来还会闪烁。

![高频蓝线与低频黑线穿过同一组离散样本](/images/game101/06-antialiasing/p33-alias.png)
*两条频率不同的曲线经过同一批白色采样点。只保留这些点，就无法从中区分原来的两条曲线。 [第 6 讲 · p.33](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf#page=33)*

走样（aliasing）最麻烦的地方是，完全不同的信号在采样点上可能恰好相同。只看这些样本，连原来的变化是快还是慢都分不清。

[衬衫上的摩尔纹](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf#page=16)是空间采样不足。视频里车轮好像在倒转，是时间采样不足。假设轮子有 12 根完全相同的辐条，转过 $30^\circ$ 就和原来一样。每帧向前转 $28^\circ$，拍到的画面与每帧向后转 $2^\circ$ 完全相同。

类似地，每秒采样 10 次，8 Hz 的余弦会被误认成 2 Hz 的余弦。把第 $n$ 个采样时刻代进去就能看出来。

$$
\begin{gathered}
\cos(2\pi\cdot 8n/10)\\
=\cos(2\pi n-2\pi\cdot 2n/10)\\
=\cos(2\pi\cdot 2n/10).
\end{gathered}
$$

采样后再把 2 Hz 滤掉，原本就有的 2 Hz 信号也会一起消失。

### 采样前的低通滤波

![同一张棋盘格分别先采样再模糊、先滤波再采样](/images/game101/06-antialiasing/p25-filter.png)
*看远处的格子。左边虽然模糊了，错误的宽条纹还在。右边的小格子逐渐过渡到平均色。 [第 6 讲 · p.25](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf#page=25)*

先模糊再采样，与先采样再模糊的区别，用一排黑白条纹就能说明。原始信号是 $0,1,0,1,\ldots$，隔一个取一个，恰好得到一整排 0。这个时候再模糊，怎么也分不清原图是纯黑还是黑白相间。先对相邻两项取平均，再降采样，结果就稳定在 0.5。

#### 傅里叶变换与卷积

傅里叶变换把信号分解成不同频率的波。缓慢的明暗变化主要在低频，锐利的边缘则含有丰富的高频成分。

[课件把零频率移到了图中央](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf#page=35)。中央一点记录整张图的平均亮度所对应的直流分量，离中心越远，变化越快。一幅竖条纹图像主要沿水平方向变亮变暗，频谱上的亮点也沿水平轴排开。条纹越密，亮点离原点越远。

[课件中的三张滤波结果](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf#page=36)可以对照着看。只保留中心是低通，图像变模糊。去掉中心是高通，平坦的墙面响应很小，墙角和窗框还能看见。取中间一圈是带通，能挑出某一尺度的纹理。

局部平均为什么能削弱高频？令 $g_i=(f_i+f_{i-1})/2$。常数输入保持不变，在 $1,-1$ 之间交替的输入却处处得到 0。这个操作是和宽度为 2 的均值核做卷积。

[卷积定理](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf#page=44)给出另一种看法，空间里与核 $h$ 卷积，在频域里就是逐频率相乘。

$$
\mathcal F(f*h)=\mathcal F(f)\,\mathcal F(h)
$$

宽度为 $a$、积分为 1 的连续方框核，频率响应是 $\sin(\pi a\nu)/(\pi a\nu)$，在 $\nu=0$ 处取极限 1。第一个零点在 $1/a$，核越宽，主瓣越窄。零点外还有旁瓣，所以方框平均也做不到把所有超出采样能力的成分彻底清干净。

#### 采样与频谱重叠

[等间距采样](https://pbr-book.org/4ed/Sampling_and_Reconstruction/Sampling_Theory)可以看成给连续函数乘一排间距为 $\Delta$ 的冲激。时域相乘对应频域卷积，冲激列的频谱又是一排间距为 $1/\Delta$ 的冲激，所以原信号的频谱会以采样频率为间隔重复。

![采样频率较高时频谱副本相互分离，采样频率较低时相邻副本重叠](/images/game101/06-antialiasing/p51-spectrum.png)
*先看上排两个相邻梯形之间的空隙。下排圈出的位置已经重叠，采完之后再做低通，也很难把混在一起的成分分开。 [第 6 讲 · p.51](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf#page=51)*

对带限信号，采样频率高于最高频率的两倍就可以避免重叠。对应图上有两种做法。

- 提高采样率，把副本拉开。
- 采样前低通，把每份频谱占用的范围缩小。

三角形边缘是突变，含有任意高的频率。实际渲染只能用有限次采样和滤波减轻走样。

### 像素覆盖率与多重采样

假设三角形和背景各自颜色均匀，一个像素大小的方框内三角形占比为 $\alpha$。在线性颜色空间里，平均颜色就是 $\alpha C_{\rm fg}+(1-\alpha)C_{\rm bg}$。实际可以用落在三角形里的样本比例估计 $\alpha$。

![每个像素里放置二乘二的采样点，落在三角形里的点标成红色](/images/game101/06-antialiasing/p63-samples.png)
*每格有 4 个样本，红点表示覆盖。 [第 6 讲 · p.63](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf#page=63)*
![平均四次覆盖测试得到百分之二十五、五十、七十五或一百的覆盖率](/images/game101/06-antialiasing/p67-average.png)
*看顶端的格子。4 个点里有 3 个在内部，估计覆盖率为 75%。 [第 6 讲 · p.67](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf#page=67)*

$2\times2$ 的采样网格共有 4 个位置，$4\times4$ 有 16 个。测 16 次覆盖和算 16 次颜色的开销差别很大。

- **SSAA** 在更密的采样位置上分别求覆盖、深度和着色，再合并。
- **MSAA** 为每个子样本保留覆盖和深度。常见配置下，同一个三角形在一个像素里的多个样本可以共享一次着色结果。它对几何边缘很有效，三角形内部密集的纹理仍然可能闪烁。

若前方的红色三角形只盖住左边两个样本，后面的蓝色三角形盖住全部四个样本，正确结果是两红两蓝。整格只存一个最近深度时，右边的蓝色也可能被挡掉。因此 MSAA 需要按采样位置记录深度。

#### 规则网格对斜边的估计

上一讲的斜边正好把像素一分为二，分成 $2\times2$ 采样也会有一半的点落在里面吗？

以像素 $(4,3)$ 的左下角为原点，格内偏移记为 $(u,v)$。对三角形 $ABC$，$x+y<8$ 变成 $u+v<1$，等号归另一个三角形。

把方格均分成四小格，在各自中心取样。$(0.25,0.25)$ 落在内部，$(0.75,0.75)$ 落在外部，另外两点恰好都压在斜边上。按上一讲的边界规则，只有第一个点归 $ABC$。

| 每个像素的采样方式 | 在边上 | 在 $ABC$ 内 | 估计覆盖率 |
| --- | ---: | ---: | ---: |
| 取中心 | 1 | 0 | 0 |
| $2\times2$ 规则网格 | 2 | 1 | 25% |
| $4\times4$ 规则网格 | 4 | 6 | 37.5% |
| $8\times8$ 规则网格 | 8 | 28 | 43.75% |

对于 $n\times n$ 网格，有 $n$ 个点刚好在斜边上，剩下的点在两边平分。所以 $ABC$ 得到的比例是 $(n^2-n)/(2n^2)$，随着 $n$ 增大才接近一半。

如果四个采样点改用 $(3,1),(7,3),(1,5),(5,7)$，单位为八分之一格，两个点在斜边这边，两个在另一边。这次就正好得到 50%。换一个斜率未必也能算准。可见固定采样数以后，样本在像素里的排布同样会影响结果。

#### FXAA、TAA 与 DLSS

[课件最后列出几种其他方法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf#page=70)。

- FXAA 在渲染好的颜色图中寻找高对比度边缘并平滑。完全没采到的细线很难找回来。
- TAA 每帧略微移动采样位置，把历史样本对齐到当前帧再合并。刚露出的区域缺少有效的历史样本，沿用旧颜色就可能拖影。
- DLSS 一类方法还借助学习到的先验，从低分辨率输入重建高分辨率画面。

### 深度测试与 Z-Buffer

画家算法先画远处，再用近处的物体覆盖它。可两个三角形相交时，左边可能是 A 挡住 B，右边却是 B 挡住 A。三块物体之间甚至能[循环遮挡](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_07.pdf#page=6)。给整个三角形排一个统一的先后次序就行不通了。

Z-Buffer 把比较限制在同一个采样位置。多个三角形可以同时通过该位置的覆盖测试，各自产生片元。以不透明物体为例，用较小的正深度表示离相机更近，初始值设为 $+\infty$。新片元深度为 $d$，颜色为 $c$，只有 $d<Z[i,j]$ 时[更新两张缓冲](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_07.pdf#page=9)。

$$
Z[i,j]\gets d,\qquad C[i,j]\gets c
$$

![同一个立方体场景的彩色渲染结果和深度缓冲区可视化](/images/game101/07-shading/p8-depth.png)
*看立方体中间的洞。露出来的是后面的地面，深度图也会在洞口突然变化。图中灰度是深度的可视化。 [第 7 讲 · p.8](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_07.pdf#page=8)*

深度 5、2、4 依次到达时，先存 5，再用 2 覆盖，最后的 4 通不过测试。只要深度互异，无论绘制顺序如何都会留下最近的 2。若两个深度恰好相等，严格小于会保留先来的，小于等于则保留后来的。

每个候选样本只比较一次，开销取决于总共测试了多少个样本。远处只占几格的三角形和铺满屏幕的三角形，计算量可以相差很大。半透明物体还要考虑透射和混合，只留最近一层会丢掉后面的颜色。

#### 深度比较方向与精度

比较之前得先弄清存的是哪个量。沿用第 4 讲的投影约定。

| 存的量 | 近端 | 远端 | 谁更近 |
| --- | ---: | ---: | --- |
| 轴向距离 $d$ | $N$ | $F$ | 小的 |
| $z_{\rm ndc}$ | $+1$ | $-1$ | 大的 |
| $\tfrac12(1-z_{\rm ndc})$ | 0 | 1 | 小的 |

沿用第 4 讲的 $N=1,F=9$。若深度缓冲存 $D=(1-z_{\rm ndc})/2$，代入透视投影式可得

$$
D(d)=\frac98\left(1-\frac1d\right).
$$

让两块表面都向远处挪 0.1 个单位。距离从 2 变到 2.1，$D$ 增加约 0.0268。从 8 变到 8.1，只增加约 0.00174。同样的位移，到了远处，写入缓冲的数只变化了前者的约十五分之一。

用定点数均匀量化 $D$ 时，每一档的宽度相同，远处能分辨的实际距离便更粗。增大深度缓冲位数、在取景允许的范围内把近平面适当推远，都能改善这种情况。

[第 5 讲](#用边函数判断覆盖)选的采样点 $(3.5,3.5)$，若三角形在这里的轴向深度为 $8/3$，背景深度为 4，就会显示三角形。三个顶点的深度是 2、6、2，怎么插值得到 $8/3$，留到[第 9 讲](#相机深度与-ndc-深度)再算。

## 第 7 讲 · 着色（光照与基本着色模型）

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_07.pdf)

### 可见性与着色

[课件里转动的立方体](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_07.pdf#page=15)只做深度测试，所有面填同一种颜色，能看清轮廓却分不出相邻的面。沿着一条棱从这个面走到另一个面，位置几乎没变，法线却转了 $90^\circ$。

例如三个面的外法线分别指向 $+x,+y,+z$，一束平行光从 $(2,1,0)$ 方向照来。把方向除以 $\sqrt5$，和三根法线做点积，得到 $2/\sqrt5,1/\sqrt5,0$。同一种白漆现在有了三档亮度，肉眼便能分清三张面。若漏掉归一化，只把方向改写成 $(4,2,0)$，原本相同的光照却会算成两倍亮。

可见性决定相机看到了哪一块表面。着色要算的是这块表面沿观察方向发出或反射了多少光。

### 漫反射与入射角

所有方向都从着色点出发。记单位法线为 $\mathbf n$，从表面指向光源、相机的单位向量分别为 $\mathbf l,\mathbf v$。注意光实际是沿 $-\mathbf l$ 照到表面上的。先只考虑一盏没有被遮挡的点光源。

![相同面积的平面正对光束和倾斜六十度时截获的光线数量](/images/game101/07-shading/p25-lambert.png)
*把小平面转过 60°，它沿着光束方向看过去的面积减半，接到的光也减半。 [第 7 讲 · p.25](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_07.pdf#page=25)*

面积为 $A$ 的小平面，从光源方向看过去的投影面积为 $A\cos\theta$。这里 $\theta$ 是法线和 $\mathbf l$ 的夹角。光照到背面时，不透明单面材质的正面收不到这束光，所以取 $\max(0,\mathbf n\cdot\mathbf l)$。

用不同半径的球包住同一个各向均匀发光的点光源。半径变为两倍，球面面积变为四倍，同样的光通量分摊到单位面积上只剩四分之一。这就是[距离平方反比](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_07.pdf#page=26)的来源。

按课上的简化模型，把表面颜色系数记作 $k_d$，点光源强度记作 $I$，距离记作 $r$。合起来就是[漫反射项](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_07.pdf#page=27)。

$$
L_d=k_d\frac{I}{r^2}\max(0,\mathbf n\cdot\mathbf l)
$$

如果光源沿原方向移到两倍距离，再把表面从正对光源转到倾斜 $60^\circ$，漫反射项就只剩下原来的 $\tfrac14\times\tfrac12=\tfrac18$。若只挪动相机，公式里甚至没有 $\mathbf v$。

**斜着看白纸，为什么不用再乘一次观察角的余弦？**

把相机向侧面移，同一小块纸在相机里占的面积变小了。能从它收到的光少了，分摊这些光的成像面积也小了。用来描述表面沿某个方向有多亮的量，已经按该方向看到的投影面积做了归一化。理想漫反射假设这个量在各个出射方向都相同。

把纸转向灯，单位面积收到的光确实变多了，所以有入射角余弦。观察方向只影响能否看到这一面的纸，理想漫反射的出射辐亮度与它无关。

这里沿用课件的 $k_d$，把比例常数放进材料系数。等到[第 15 讲](#理想漫反射的归一化)用半球上反射回去的总能量定义反射率 $\rho$，就能算出相应的漫反射系数是 $\rho/\pi$。

#### 点光源与方向光

已知表面点 $P=(0,0,0)$ 和点光源 $S=(0,3,4)$。向量 $S-P$ 一次给出两样东西，长度 $r=5$ 用来算衰减，单位方向 $\mathbf l=(0,3/5,4/5)$ 用来算夹角。取 $\mathbf n=(0,0,1)$、$I=25$，刚才的式子就剩 $0.8k_d$。

在白光下，若 $k_d=(0.8,0.4,0.1)$，漫反射颜色为 $(0.64,0.32,0.08)$。换成只含蓝光的灯，逐通道相乘后只剩蓝通道的 0.08。纸张看上去是什么颜色，也要看光源提供了哪些成分。

若光源足够远，不同点看到的入射方向和照明强度几乎相同，可以近似为方向光，直接给定方向和强度。点光源则要在每个着色点重新算距离和方向。

### 半程向量与镜面高光

在釉面杯子上挑一个固定的点。只移动相机，漫反射项不变，但杯子上的高光会移动。这里最直接的想法是算出镜面反射方向，看它和视线差多少。

按前面统一向外的方向约定，光沿 $-\mathbf l$ 照向表面。用[镜面反射公式](#镜面反射)翻转法向分量，得到

$$
\mathbf r=2(\mathbf n\cdot\mathbf l)\mathbf n-\mathbf l
$$

Phong 反射模型比较 $\mathbf r\cdot\mathbf v$。Blinn–Phong 换了一个角度，假设光恰好反射进相机，这时表面的法线应该指向哪里？

法线应当平分 $\mathbf l$ 和 $\mathbf v$ 的夹角。把两根等长的箭头画成菱形的邻边，沿对角线走就是两者之和。对角线平分夹角，所以把**单位向量**相加再归一化就得到了[半程向量](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=8)。

$$
\mathbf h=\frac{\mathbf l+\mathbf v}{\|\mathbf l+\mathbf v\|}
$$

在光照到的正面，$\mathbf h$ 越接近法线，镜面高光项就越强。

$$
L_s=k_s\frac{I}{r^2}\max(0,\mathbf n\cdot\mathbf h)^p
$$

指数 $p$ 控制亮斑有多集中。例如点积为 $0.9$ 时，$0.9^8\approx0.43$，$0.9^{64}\approx0.0012$。正中间的 $1^p$ 始终是 1，稍微偏一点的地方却暗得很快，所以亮斑变窄。

两个模型都在理想镜面方向达到峰值，但同一个指数 $p$ 并不对应相同的高光宽度。让光源、法线和眼睛保持共面，视线从镜面方向偏开 $20^\circ$，半程向量只偏了 $10^\circ$。因此 Blinn–Phong 的亮斑更宽，可以对照[课件的余弦曲线](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=9)。这里默认光源和相机都在表面正侧，背面的灯对正面的直接光贡献为零。

### Blinn–Phong 着色模型

模型还加了一项与方向无关的[环境光](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=11) $L_a=k_a I_a$，粗略补偿没有直接照到的部分。合起来得到

$$
L=L_a+L_d+L_s
$$

![同一模型的环境光、漫反射、高光和三者相加的结果](/images/game101/08-pipeline/p12-lighting.png)
*单看最左边，能看出轮廓，却很难看出表面朝向。中间两项分别给出了明暗起伏和亮斑。 [第 8 讲 · p.12](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=12)*

常量环境光能让背光面亮起来，却表现不出第 1 讲里红地毯反射到白墙上的颜色。

#### 同一个点的两次着色

沿用点光源例子，$\mathbf l=(0,3/5,4/5)$，法线沿 $+z$，白光下的漫反射项为 $(0.64,0.32,0.08)$。设镜面项的三个通道系数都是 0.2，高光指数为 32，环境项各通道都是 0.02。这里 $I/r^2=1$。

1. **相机在镜面反射方向**。取 $\mathbf v=(0,-3/5,4/5)$，相加后两个 $y$ 分量抵消，$\mathbf h=\mathbf n$。每个通道加上 0.2 的高光和 0.02 的环境光，得到 $(0.86,0.54,0.30)$。
2. **相机正对表面**。取 $\mathbf v=(0,0,1)$，这时 $\mathbf l+\mathbf v=(0,3/5,9/5)$。归一化后 $\mathbf n\cdot\mathbf h=3/\sqrt{10}$，高光只剩 $0.2\times0.9^{16}\approx0.037$。最后的颜色约为 $(0.697,0.377,0.137)$。

第二次相机看得更正，高光却更暗。对着表面和对着光源的镜面反射方向，只有灯也在正前方时才是同一个方向。两次颜色都在线性空间里相加，显示时还会做编码。

### 局部着色与光线追踪

我当时想，先不考虑光源被遮挡，Blinn–Phong 和只做一次光线追踪，算出来的结果是不是一样的？

这里的遮挡其实有两处。一个是相机看到了谁，另一个是这个点能不能看到光源。想比较颜色，可以先只考虑第一处。

- 光栅化用覆盖测试和深度测试选出离相机最近的表面。
- 光线投射从相机穿过同一个采样点，取最近的有效交点。

对同一组不透明三角形，相机、裁剪范围和采样位置一致，忽略共享边、数值误差等细节，两种做法会找到同一个表面点。再用相同的位置、法线、材质和灯光，**都代入 Blinn–Phong**，就应当得到相同的颜色。仅仅发一条相机射线，还没有规定用什么方法算颜色。

再看第二处。把一本书插到灯和杯子之间，着色点的法线、光源方向、距离都没变，代进原来的公式还会得到同样的亮度。要产生阴影，就得额外判断从着色点到灯之间有没有遮挡物。光线追踪可以用阴影射线来查。

多盏灯时，记第 $i$ 盏点光源的可见性为 $V_i\in\{0,1\}$，按灯累加。

$$
L=L_a+\sum_i V_i(L_{d,i}+L_{s,i})
$$

比如一盏红灯和一盏白灯同时照着杯子，书只挡住红灯，就只去掉红灯的直接光。环境项近似整个环境提供的背景光，放到求和之外。这里的 $V_i$ 正是[局部着色](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_07.pdf#page=22)单看一个表面点得不到的量。

## 第 8 讲 · 着色频率、图形管线与纹理映射

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf)

### 着色频率

![不同网格密度下，逐面、逐顶点和逐像素着色的球体对比](/images/game101/08-pipeline/p19-shading.png)
*横着看第一排，三颗球的三角形数量相同。右边的高光已经很圆，外轮廓却仍然有棱角。 [第 8 讲 · p.19](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=19)*

- **Flat shading** 用面法线为整个三角形算一次颜色，相邻面之间能看见突变。
- **Gouraud shading** 在三个顶点分别着色，再把颜色插值到内部。
- **Phong shading** 先在片元位置插值顶点法线等属性，重新归一化法线，再在片元处计算光照。

逐顶点和逐片元的差别，在一处很小的高光上就能看出来。假设一条边两端的单位法线为 $(-0.6,0.8)$ 和 $(0.6,0.8)$，半程向量近似固定为 $(0,1)$，高光指数为 32。求边的空间中点处的高光因子。

- 先算高光，两端都是 $0.8^{32}\approx0.00079$，取完平均仍然这么暗。
- 先插法线，中点得到 $(0,0.8)$，重新归一化得到 $(0,1)$。这次点积是 1，高光项也是 1。

结果差了上千倍。归一化、乘方都是非线性操作，先插值再着色与先着色再插值不能随便交换。小高光落在三角形内部而三个顶点都很暗，Gouraud shading 就可能完全漏掉高光。

[Phong shading](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=18) 说的是在哪儿算光照。上一讲的 Blinn–Phong 是算光照用的公式。两者可以一起用。

一个铺满屏幕的三角形，逐顶点算光照只用三次，逐片元可能要几百万次。但如果网格很密，一个三角形只占一两个像素，顶点数量和可见片元数量就接近了。小到连采样点都没覆盖的三角形，也要先处理顶点才能知道这一点。

### 顶点法线与法线变换

知道球心 $O$ 和表面点 $P$，就能直接取 $\operatorname{normalize}(P-O)$。只有三角网格时，先把两条边叉乘得到面法线，再对[共享顶点的相邻面](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=20)做平均，最后归一化。

叉积的长度是三角形面积的两倍。把未经归一化的叉积相加，相当于按面积加权。先把每个面法线归一化再加，才是每个面权重相同。立方体的棱角要保持锐利，棱两侧就要保留各自的法线，不能跨过去平均。

#### 逆转置矩阵

如果把模型横向拉长一倍，法线能不能也跟着横向放大一倍？取切向量 $(1,1)$ 和法线 $(-1,1)$，变换后得到 $(2,1)$ 和 $(-2,1)$，点积变成了 $-3$。法线已经不垂直于表面了。

设可逆线性变换为 $A$，切向量变为 $A\mathbf t$。新法线需要与所有变换后的切向量垂直。为了消掉切向量前面的 $A$，点积左边应当出现 $\mathbf n^\top A^{-1}$，把它转回列向量就得到 $A^{-\top}\mathbf n$。

$$
(A^{-\top}\mathbf n)^\top(A\mathbf t)
=\mathbf n^\top\mathbf t=0
$$

刚才的例子里，逆转置让法线变成 $(-1/2,1)$，点积恰好回到 0。用于着色前还要归一化。只做旋转时 $R^{-\top}=R$，这也解释了为什么有时直接乘原矩阵看不出问题。

#### 立方体的 8 个位置与 24 份顶点记录

几何上立方体只有 8 个角，但每个角有三张面相交。想保留棱角，同一个位置就得配三根不同的法线。假设每条顶点记录只存一个位置、一根法线和一对 UV，同一面上的两个三角形可以共用记录，相邻面则要分开。

| 数的对象 | 数量 | 用途 |
| --- | ---: | --- |
| 不同的空间位置 | 8 | 决定外形 |
| 不同的顶点记录 | 24 | 保留每个面的法线和贴图坐标 |
| 三角形引用的角 | 36 | 每三个索引装配一个三角形 |

若按空间位置强行把 24 份记录合成 8 份，几何轮廓不会变，棱边却可能看起来像磨圆了。

### 图形管线中的顶点与片元

![从顶点处理到帧缓冲的图形管线，同一组四个顶点组成两个三角形](/images/game101/08-pipeline/p23-pipeline.png)
*顺着中间一列看。先有顶点和三角形，光栅化之后才有一格格等待着色的片元。 [第 8 讲 · p.23](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=23)*

1. **顶点着色器**把顶点变到裁剪空间，同时传出法线、纹理坐标等属性。图元装配把顶点连成三角形。
2. 经过裁剪、齐次除法和视口变换，三角形落到屏幕上。**光栅化器**检查哪些采样位置被覆盖，给片元插值出属性。
3. **片元着色器**读取属性，查询纹理、计算颜色。深度测试判断是否被挡住。通过测试后，还可能和缓冲区里的颜色混合。

一个像素可能先后收到好几个片元（fragment）。若能提前确定某个片元一定会被挡住，硬件就可能跳过它的着色计算。

逐顶点着色时，传给光栅器的是三个顶点的颜色。逐片元算光照时，还需要把各顶点的法线、位置等属性传下来。两者的覆盖测试都用同一组三角形裁剪坐标。

比如点光源固定在世界坐标系里，可以让顶点着色器在裁剪坐标之外再输出一份世界位置。片元着色器拿光源位置减去插值后的世界位置，才能求出指向光源的方向。直接用屏幕上的 $(x,y)$ 和世界里的光源位置相减，连坐标系都对不上。

#### 片元着色器里的漫反射

[这段着色器](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=30)只写了一个片元要做的事。把贴图记作 `albedo`，光实际传播的方向记作 `ray`，先按漫反射项来写，暂时把白光强度取为 1。

```glsl
vec3 n = normalize(normal);
vec3 l = normalize(-ray);
vec3 baseColor = texture(albedo, uv).rgb;
vec3 color = baseColor * max(dot(n, l), 0.0);
```

贴图和方向光在一次绘制中保持不变，可以作为 `uniform` 传入。`uv` 和 `normal` 由光栅器插值。两端都是单位法线，中点插值结果也未必是单位向量，第一行需要重新归一化。点积前，两根向量还得在同一坐标系里。

例如贴图在这个位置给出 $(0.8,0.4,0.2)$，单位法线是 $(0,0,1)$，光沿 $(0.6,0,-0.8)$ 传播。取反后的入射方向与法线点积为 0.8，所以这个片元得到 $(0.64,0.32,0.16)$。回头看课件里 `-lightDir` 的负号。漏掉它，这张朝向光源的面反倒会被算成全黑。

着色器本身没有遍历屏幕的循环。CPU 提交网格、着色器和资源，GPU 并行执行顶点和片元程序。[图形管线](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=35)还用专门的硬件做覆盖测试、纹理采样等工作。一个顶点可以被好几个三角形共享，一个像素也能收到多个片元，两段程序的执行次数不必相等。

### 纹理坐标与曲面参数化

[课件把三种空间排在一起](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=38)。同一个三角形，放在桌上可以用厘米量，投到屏幕上用像素量，摊在贴图上又用纹素量。相机离桌面越来越远，桌面尺寸和原图尺寸都没变，屏幕上的三角形却在缩小。

给三角形的每个角再配一对 $(u,v)$，表示它在二维贴图里的位置。同一个三角形现在有两套坐标，一套决定画到屏幕的哪里，一套决定去贴图的哪里取值。转动相机时，眼角在屏幕上的位置会变，它在贴图里对应的 UV 却可以保持不动。

![左侧是贴好纹理的脸，右侧是相同模型在 UV 空间展开的贴图与三角网格](/images/game101/08-pipeline/p41-texture.png)
*在两张图里找同一只眼睛。右边的眼睛变了形，贴回左边的曲面时又对上了。 [第 8 讲 · p.41](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=41)*

着色时按 $(u,v)$ 查询贴图，将读到的颜色作为漫反射系数 $k_d$。网格只给出了三角形各顶点的 UV，三角形内部的坐标要通过插值得到。

试着把地球仪沿一条经线剪开，摊成一张图。剪开处的同一个空间位置，在贴图左边记作 $u=0$，右边记作 $u=1$。如果强行让接缝两侧共用同一组 UV，一个贴着边界的小三角形就可能横跨整张地图。**位置可以共享，法线和 UV 要看表面的连接方式。** [第 11 讲](#点云网格与拓扑)读 OBJ 文件时会再碰到这一点。

#### 纹理重复与接缝

[课件把同一块纹理铺在很多地方](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=44)。把一张地砖贴图沿水平方向重复 3 次，可以把表面的 $u$ 从 0 到 1 改为从 0 到 3，采样时取小数部分。这样 $u=0.2,1.2,2.2$ 都会查到同一列。若采样器选的是边缘钳制，超过 1 的区域只会沿用最后一列，原来的砖面就被拖成了条纹。

即使用了重复寻址，贴图最左和最右的砖缝若对不上，每隔一块仍会露出一道断口。检查时可以先换成规则棋盘格。格子宽窄变化说明参数化有拉伸，整排图案在某个位置突然跳开，则要再看 UV 的接缝和采样器如何处理边界。

这里操作顺序也会影响结果。先假设一条边的两端到相机的深度相同，$u$ 分别为 0.95 和 1.05，跨过两块重复地砖的交界。

- 先插值，中点 $u=1$，重复寻址后正好落在砖缝。
- 先取小数部分，两个端点变成 0.95 和 0.05，中点 $u=0.5$，跑到了砖面中央。

所以顶点应当保留连续的 UV，插值完成后再由采样器处理边界。如果两端深度不同，连屏幕中点该用哪一组插值权重都得重新算。

## 第 9 讲 · 着色（重心插值与纹理过滤）

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf)

屏幕上某一点的颜色由三个顶点插值得到，那这个插值到底是在二维屏幕上做，还是在三维空间里做？

先限定一下这里说的颜色。逐顶点着色插值的是顶点颜色，逐片元着色往往插值法线、位置和 UV，到片元才计算颜色。它们都有同一个问题，手里已知的是像素在屏幕上的位置，想求的却是三维表面上对应位置的属性。

### 重心坐标与面积比

先在屏幕上找位置。对三角形内的点 $p$，希望把它写成三个顶点的加权平均。

$$
p=\lambda_A A+\lambda_B B+\lambda_C C
$$

三个权重相加为 1。在顶点 A 处，权重是 $(1,0,0)$。沿着对边 BC 走，A 的权重始终为零。三角形的重心则是三个权重都等于 $1/3$ 的那个点。

这里为什么不按到各顶点的距离取倒数，再归一化？把 $p$ 放在 BC 边上就能看出问题。它离 A 的距离有限，A 仍有一份权重。给 A 换个颜色，连对边 BC 都会变，相邻三角形在公共边上也可能接不上。

![连接内部点和三个顶点，把三角形划为三个小三角形](/images/game101/09-textures/p9-areas.png)
*顶点 A 的权重要看对面的三角形 pBC。p 越靠近 A，pBC 的面积越大。 [第 9 讲 · p.9](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=9)*

三角形 $pBC$ 和 $ABC$ 共用底边 BC，面积之比等于高之比。从 BC 到 A，$p$ 到对边的高度从 0 线性增加到 A 的高度，正好满足 A 的权重要求。用[第 2 讲的边函数](#叉积与方向判断)计算有向面积，分子分母里的 $1/2$ 可以直接约掉。

$$
\lambda_A=\frac{E_{BC}(p)}{E_{BC}(A)}
$$

其余两项循环替换字母。$p$ 在 BC 上时，$E_{BC}(p)=0$。只要相邻三角形给 B、C 的属性相同，沿整条公共边两边的插值就一致。点越出某条边，对应权重变负，三个数仍然和为 1，这时就是外推。三角形退化成线段时分母为零，不能再这样求权重。

[第 5 讲](#用边函数判断覆盖)已经算过这个例子。屏幕顶点为 $(2,2),(6,2),(2,6)$，总面积为 8。对采样点 $p=(3.5,3.5)$，沿 AB、BC、CA 三条边算出的值是 $(6,4,6)$。换成 A、B、C 各自**对边**的顺序，除以两倍总面积，得到

$$
\begin{aligned}
(\lambda_A,\lambda_B,\lambda_C)
&=\frac{1}{16}(4,6,6)\\
&=(1/4,3/8,3/8)
\end{aligned}
$$

### 透视投影下的中点

用这组权重能把屏幕上的 $p$ 还原出来。直接用它们插值空间里的颜色会怎么样？

![从相机看向一条倾斜的红线段，线段中点的投影与屏幕上两端投影的中点错开](/images/game101/09-textures/cs248a-p16.png)
*看屏幕中间的两个黑点。proj(P) 是空间中点的投影，下面的 Pmid 才是投影线段的中点。 [Stanford CS248A · p.16](https://gfxcourses.stanford.edu/cs248a/winter25content/media/texture/04_texture.pdf#page=16)*

先看 AB 这条边。屏幕上的中点是 $(4,2)$，两端各占一半。可空间里的 A、B 分别是 $(-1,-1,-2)$ 和 $(3,-3,-6)$，取它们的中点得到 $(1,-2,-4)$。投影后横坐标为

$$
x_s=4(1+1/4)=5
$$

空间中点投影后的横坐标是 5，而投影线段的中点在 4。要投影到 $x_s=4$，空间点的 $x$ 必须为 0。沿着 AB 从 $-1$ 走到 $3$，只要走四分之一就到了 0。

如果 A 是红色，B 是蓝色，颜色沿空间线段线性变化，**屏幕上走了一半，在三维空间里才从 A 走了四分之一**。这里应该有 75% 的红和 25% 的蓝。靠近相机的一段在画面上占得更长。

### 透视校正插值

记屏幕重心坐标为 $\lambda_i$，三维表面上的重心坐标为 $\beta_i$，顶点到相机的轴向距离为 $d_i$。[投影会改变重心坐标](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=12)，因为各个顶点投影时除以了不同的深度。

[这个推导](https://dreamfields.github.io/2022/02/26/GAMES101%E9%87%8D%E8%A6%81%E5%85%AC%E5%BC%8F%E6%8E%A8%E5%AF%BC%E8%A1%A5%E5%85%85/)从反方向想更容易。假设已经知道 $\beta_i$，先在三维空间插值得到 $x=\sum_i\beta_i x_i$ 和 $d=\sum_i\beta_i d_i$，再把点投影。只看横坐标，略去所有顶点共用的焦距和视口变换。

$$
\begin{aligned}
\frac{x}{d}
&=\frac{\sum_i \beta_i x_i}{d}\\
&=\sum_i\frac{\beta_i d_i}{d}\frac{x_i}{d_i}
\end{aligned}
$$

$y$ 也有同样的关系。右边的 $x_i/d_i$ 是投影后的顶点横坐标，前面的系数之和等于 1。所以屏幕权重是 $\lambda_i=\beta_i d_i/d$。每个权重除以相应的深度，再归一化，得到

$$
\beta_i=\frac{\lambda_i/d_i}{\sum_j\lambda_j/d_j}.
$$

屏幕上线段 AB 的中点，两个权重各为 $1/2$，两端深度为 2 和 6。相除得到 $1/4$ 和 $1/12$，归一化后正好是 $3/4$ 和 $1/4$。**计算仍在屏幕上进行，结果等价于在三维三角形上找到对应点，再做线性插值。**

可以用两个特殊情况检验这个式子。

- $p$ 正好落在 A 上时，只有 $\lambda_A=1$，校正后仍是 $(1,0,0)$。
- 三个顶点等深时，分子分母中的 $1/d_i$ 能同时约掉，$\beta_i=\lambda_i$。

图形管线一般用透视除法前的 $w_i$ 做校正。课件取 $w_i=z_i=-d_i$，公共的负号会约掉。正交投影的 $w_i$ 都为 1，也可以直接用屏幕权重。

#### 从像素位置求 UV

再回到三角形内部的 $p=(3.5,3.5)$。三个深度依次为 $2,6,2$。

| 顶点 | $\lambda_i$ | $\lambda_i/d_i$ | $\beta_i$ |
| --- | ---: | ---: | ---: |
| A | $1/4$ | $1/8$ | $1/3$ |
| B | $3/8$ | $1/16$ | $1/6$ |
| C | $3/8$ | $3/16$ | $1/2$ |

B 和 C 的屏幕权重一样，B 的深度却是 C 的三倍，所以校正后 B 的权重只有 C 的三分之一。颜色、法线、UV 等在三角形表面上线性插值的属性，都可以用同一组 $\beta$ 加权。若插值的是法线，着色前还要归一化。

给三个顶点依次分配 UV 坐标 $(0,0),(1,0),(0,1)$。只有 B 提供非零的 $u$，只有 C 提供非零的 $v$，所以

$$
(u,v)=(\beta_B,\beta_C)=(1/6,1/2)
$$

如果直接用屏幕权重，就会查到 $(3/8,3/8)$。哪怕三角形的轮廓完全正确，花纹也会贴歪。

![两个三角形组成同一块棋盘，直接插值时格线在对角线处转折，透视校正后格线连贯](/images/game101/09-textures/cs248a-p17.png)
*沿着一条格线穿过橙色对角线。左图的线在这里拐了弯，右图里的直线仍然是直线。 [Stanford CS248A · p.17](https://gfxcourses.stanford.edu/cs248a/winter25content/media/texture/04_texture.pdf#page=17)*

#### 相机深度与 NDC 深度

上面推导出 $\lambda_i=\beta_i d_i/d$，所以 $\sum_i\lambda_i/d_i=\sum_i\beta_i/d=1/d$。表格中间一列相加是 $3/8$，相机空间轴向深度就是[第 6 讲](#深度测试与-z-buffer)提过的 $8/3$。把三维坐标按 $\beta_i$ 加权，得到

$$
X=(-1/3,-1/3,-8/3)
$$

重新投影，两个轴都是 $4(1-1/8)=3.5$，回到了原来的像素中心。

这里可以反过来和第 13 讲的光线求交核对。相机经过这个像素中心的射线方向与 $(-1/8,-1/8,-1)$ 平行，射线走到深度 $8/3$ 就落在 $X$。若对 $2,6,2$ 直接做屏幕线性插值得到 $3.5$，已经越过了这个面。和另一块深度为 3 的表面比较时，连前后次序都会反过来。

由投影矩阵可知，$z_{\rm ndc}$ 已经是 $1/d$ 的一次函数，可以直接按屏幕重心坐标插值。本例 $N=1,F=9$，三个顶点的 NDC 深度依次是 $-1/8,-7/8,-1/8$。插值结果为 $-13/32$，与把 $d=8/3$ 代回深度公式完全相同。

### 纹素中心与双线性插值

上一步从三个顶点得到连续的 $(u,v)$，现在要查贴图。贴图里只有离散的纹素（texel），还需要做一次插值。这里用到的邻居变成了 UV 附近的纹素。

![同一块眼睛纹理放大后，最近邻、双线性与双三次过滤的对比](/images/game101/09-textures/p23-magnify.png)
*看眼睑和头发。最近邻的色块边界清楚可见，双线性让过渡连续，但原图里没有的细节不会凭空出现。 [第 9 讲 · p.23](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=23)*

设一张 $4\times4$ 的小纹理，UV 原点在左下角。最左边那个纹素覆盖 $u\in[0,1/4]$，中心在 $1/8$。若把中心标为第 0 列，就要让 $4\times(1/8)$ 算出来的半格回到 0。这就是下面减去 $0.5$ 的原因。

$$
(x_t,y_t)=(4u-0.5,4v-0.5)
$$

刚才的 $(1/6,1/2)$ 对应 $(1/6,1.5)$。它在第 0、1 列之间，离左边中心六分之一格，纵向正好落在第 1、2 行中间。

![红点在四个纹素中心之间，s 和 t 表示相对左下角的横向和纵向偏移](/images/game101/09-textures/p19-bilinear.png)
*图中的黑点是纹素中心。先在上下两行各插一次，再在两行的结果之间插一次。 [第 9 讲 · p.19](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=19)*

假设只看一个颜色通道，下面两个值是 30、90，上面两个值是 90、150。

$$
\begin{aligned}
c_0&=30+(90-30)/6=40\\
c_1&=90+(150-90)/6=100\\
c&=(40+100)/2=70
\end{aligned}
$$

若用未经透视校正的 UV，换算后恰好落在 $(1,1)$，取到的是 90。双线性插值只负责估计给定位置的颜色，解决不了查错位置的问题。

#### 最近邻、双线性与双三次

对刚才的四个纹素，最近邻只挑一个。沿着一行慢慢移动，越过两个中心的分界点，颜色会突然跳变。双线性过滤用水平方向的小数 $s$ 和竖直方向的小数 $t$，给四个角的权重依次为

$$
\begin{matrix}
(1-s)t & st\\
(1-s)(1-t) & s(1-t)
\end{matrix}
$$

两行分别加起来是 $t$ 和 $1-t$，常量贴图经过过滤不会改变。固定任一坐标时结果沿另一轴线性变化，但同时改变 $s,t$ 会出现乘积项，所以沿对角线一般不再是一次函数。[双三次插值](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=23)在各轴上考虑更多邻居，常用 $4\times4$ 的范围换取更平滑的变化。它改善放大时的过渡，仍然不能替代缩小时的区域平均。

#### 从纹理值算到像素亮度

先假设贴图存的是线性灰度，只算漫反射，刚才的 70 对应 $k_d=70/255$。

用相机空间里的两条边做叉积，$(B-A)\times(C-A)=(8,0,8)$。归一化后，法线为 $(1,0,1)/\sqrt 2$。让光源位于这个表面点沿 $+z$ 方向 2 个单位处，强度为 4。

$$
L_d=\frac{70}{255}\cdot\frac{4}{2^2}\cdot\frac{1}{\sqrt{2}}
\approx 0.194
$$

移动光源时，纹理中读出的 70 不变，着色结果却会随光照方向和距离改变。

### 纹理缩小与走样

双线性插值已经让纹理的颜色连续了，远处的棋盘格为什么还会闪？如果一个像素盖住了 $8\times8$ 个黑白格子，平均结果应该接近灰色。只取中心附近的四个纹素，读到的可能是一片黑，也可能是一片白。

![透视缩短的网格地面，参考图与逐点采样图的对比](/images/game101/09-textures/p25-grid.png)
*远处的细线挤进同一个屏幕像素。右图出现了原来没有的粗纹路和断线。 [第 9 讲 · p.25](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=25)*

一个像素在屏幕上占一小块面积，把它映回纹理，也会覆盖一片区域，叫作这个像素的**纹理足迹**（footprint）。

![屏幕像素映射到纹理后，从小于一格逐渐变为覆盖多个纹素的斜四边形](/images/game101/09-textures/p26-footprint.png)
*蓝点是中心，浅紫色才是整个像素对应的区域。只读中心附近的四个纹素，在右侧会遗漏大部分信息。 [第 9 讲 · p.26](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=26)*

镜头贴近地面时，一个纹素可能铺到好几个像素上，需要在纹素之间补值。看向远处时，一个像素可能盖住几十个纹素，需要估计整片区域的平均值。又回到了[第 6 讲](#采样前的低通滤波)的先滤波、后采样。

### Mipmap 层级与三线性插值

把原图记作第 0 层，每次把相邻 $2\times2$ 的纹素预先过滤成一个，宽、高各减半。第 3 层一个纹素大致汇总了原图 $8\times8$ 的区域。

![一张 128 乘 128 的纹理逐级预过滤到单个纹素](/images/game101/09-textures/p32-pyramid.png)
*越往后，单个纹素代表的原图范围越大，细节也越少。 [第 9 讲 · p.32](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=32)*

对于边长是 2 的幂的正方形贴图，整条链占用的纹素总数约为原图的 $1+1/4+1/16+\cdots=4/3$。多花约三分之一的空间，就能复用许多不同尺度的平均结果。

![屏幕中心样本和右侧、上侧的邻点映射到纹理后，形成两条长度不同的向量](/images/game101/09-textures/p35-lod.png)
*屏幕上相隔一个像素的两个采样点，在纹理上的距离可以用第 0 层的纹素数来衡量。 [第 9 讲 · p.35](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=35)*

#### 层级的计算

设原图宽高为 $W_t,H_t$，用 $\mathbf q=(W_tu,H_tv)$ 表示纹素单位的坐标。比较同一个三角形上相邻屏幕位置的 $\mathbf q$。

$$
\begin{aligned}
L_x&=\|\mathbf q(x+1,y)-\mathbf q(x,y)\|\\
L_y&=\|\mathbf q(x,y+1)-\mathbf q(x,y)\|\\
L&=\max(L_x,L_y)
\end{aligned}
$$

第 $D$ 层的一个纹素沿每个方向覆盖原图的 $2^D$ 个纹素。希望这个长度和 $L$ 接近，就令 $2^D=L$，因此 $D=\log_2 L$。实际选取时限制在已有层级内，$L\le1$ 用第 0 层。

如果屏幕上向右一格跨过 6 个纹素，向上一格跨过 2 个，$D=\log_2 6\approx2.585$。硬选第 2 层或第 3 层，镜头一动就可能看见明显分界。于是先在两层各做一次双线性插值，再在两次结果间做线性插值。

$$
c\approx0.415\,c_2+0.585\,c_3
$$

这就是三线性插值。第三个维度是 Mipmap 层级。

#### 同一个像素的纹理足迹

仍看 $p=(3.5,3.5)$ 和那张 $4\times4$ 贴图。为了算差分，沿同一三角形的插值公式分别向右、向上延伸一个像素。两处恰好在共边上，这里只延续当前三角形的属性，不能拿相邻三角形的 UV 相减。

| 屏幕位置 | B、C 的屏幕权重 | 透视校正后的 $(u,v)$ |
| --- | --- | --- |
| $(3.5,3.5)$ | $(3/8,3/8)$ | $(1/6,1/2)$ |
| $(4.5,3.5)$ | $(5/8,3/8)$ | $(5/14,9/14)$ |
| $(3.5,4.5)$ | $(3/8,5/8)$ | $(1/6,5/6)$ |

拿向右的一步看，两个顶点的权重分别除以 6 和 2，得到 $5/48$ 和 $9/48$，再除以它们的和。换成纹素单位，横纵两个方向的差分是

$$
\begin{aligned}
\Delta_x\mathbf q&=(16/21,\ 12/21),\\
\Delta_y\mathbf q&=(0,\ 4/3).
\end{aligned}
$$

长度分别是 $20/21$ 和 $4/3$。因此本例取 $D=\log_2(4/3)\approx0.415$。第 0 层已经查到 70，现在还需要到第 1 层用同一个 UV 查一次，再给它约 41.5% 的权重。

同一张图若换成 $8\times8$ 的贴图，UV 和屏幕位置都没变，两条差分的长度却要翻倍。$\log_2(2L)=1+\log_2L$，选出的层级正好多一级。

### 各向异性过滤

假设像素足迹是 $16\times1$ 的长条。取最长边来选 Mipmap，会选到第 4 层，近似用 $16\times16$ 的区域求平均。长边方向需要的过滤强度够了，短边方向却混进了周围很多不该取的颜色。

![使用三线性 Mipmap 过滤的地面，远处网格逐渐变糊](/images/game101/09-textures/p42-trilinear.png)
*三线性过滤。远处的线条先糊成一片。 [第 9 讲 · p.42](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=42)*
![对同一地面使用各向异性过滤，远处仍能辨认分开的线条](/images/game101/09-textures/p43-anisotropy.png)
*各向异性过滤。沿着地面看得更远，横向细节保留得更多。 [第 9 讲 · p.43](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=43)*

Mipmap 选层级时取了两个方向的较大值，丢掉了短边长度和方向。各向异性过滤可以沿短边选较细的层级，沿长边多取几个样本再合并。

#### Ripmap 与区域求和表

[Ripmap](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=45) 让水平、竖直方向各自独立缩小 1、2、4、8 倍，存下各种组合。两个方向的级数和都趋近于 2，总面积约为原图的 4 倍。Mipmap 两个方向同步减半，才只需约 $4/3$ 倍。

还可以存一张[区域求和表](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=45)。记 $S(x,y)$ 为从原点到 $(x,y)$ 左下方、下标分别小于 $x,y$ 的纹素之和。要求矩形 $[a,b)\times[c,d)$ 的总和，先取右上角的大块，减去左边和下边，再把减掉两次的左下角加回来。

$$
\begin{aligned}
T={}&S(b,d)-S(a,d)\\
&-S(b,c)+S(a,c)
\end{aligned}
$$

再除以矩形面积即可。无论矩形有多大，整数边界的查询总共只读四处。难处在于斜着的足迹。用一个水平矩形框住斜长条，会混入大量条带外的颜色。

#### 椭圆加权平均（EWA）

[椭圆加权平均](https://www.pbr-book.org/3ed-2018/Texture/Image_Texture)把屏幕上的小圆通过局部线性映射变成纹理中的椭圆。沿屏幕横、纵方向各走一步得到的两根 UV 差向量，既有长度也有方向，合起来决定了椭圆的形状。只积累椭圆内部的纹素，按距中心的远近给不同权重，最后除以权重和。这样长条转过角度，过滤区域也能跟着转。

## 第 10 讲 · 纹理的应用与几何的基本表示

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf)

### 纹理的不同用途

沿用[第 9 讲](#从纹理值算到像素亮度)的像素。把查到的值交给 $k_d$，改变的是反射颜色。交给法线，就会改变入射角和高光位置。若在投影之前就拿它去移动顶点，连这个像素是否被覆盖都有可能改变。

所以纹理可以理解成一张查找表。理解一张贴图要先看它用什么坐标查询，再看读到的数字代表什么。

#### 环境贴图

光滑金属球上能看到周围房间的倒影。由视线和法线算出反射方向，沿这个方向查环境贴图就能近似得到反射光的颜色。

经纬图在两极附近拉伸严重。立方体贴图（cube map）相当于在同一点朝六个方向各拍一张图。查询时比较方向向量三个分量的绝对值，最大的分量决定哪一对面，再取符号判断具体是哪一面。

![从立方体中心出发的方向和六个面中的一个相交，面内位置对应二维坐标](/images/game101/10-geometry/p12-cubemap.png)
*方向决定落在哪一面，交点决定在这张图上查哪里。 [第 10 讲 · p.12](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=12)*

例如查询方向 $(4,2,-1)$，立方体坐标范围为 $[-1,1]^3$。$x$ 分量最先到达 1，此时交点是 $(1,1/2,-1/4)$。按图中右侧面的约定，取 $+y,+z$ 为面内的 $u,v$ 正向，把后两个坐标从 $[-1,1]$ 映到 $[0,1]$，就得到 $(3/4,3/8)$。方向向量放大两倍，交点不变。六个面的方向约定要和制图时一致，否则反射图案会在棱上翻转。

同一个方向在房间中央看到的是窗户，在墙角可能只看见墙。一张环境贴图只记录一个位置周围的光。把它用于别的位置，相当于假定环境足够远，平移引起的视差可以忽略。

### 凹凸映射、法线贴图与位移映射

把一道划痕画成颜色贴图上的暗线，光源换到另一边，线条仍然是暗的。真实凹槽两侧的朝向不同，明暗会随光源方向改变。这种效果可以通过改变着色法线来近似。

#### 从高度求法线

![黑色曲线表示原表面，橙色曲线表示高度起伏，P 点处的法线需要随坡度改变](/images/game101/10-geometry/p15-height.png)
*给整张高度图加同一个常数，曲线整体抬高，斜率却不变。 [第 10 讲 · p.15](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=15)*

**凹凸映射（bump mapping）** 用一张高度图 $h(u,v)$ 存相对起伏。比较相邻纹素的高度，估计两个方向上的坡度，再用坡度修正着色法线。课件把一小片表面看作局部平面，原法线沿 $+z$，此时可写成

$$
\mathbf n'=\operatorname{normalize}(-h_u,-h_v,1)
$$

也可以直接从切向量推出来。把局部表面写成 $(u,v,h(u,v))$，这里两个参数已经换算到正交切平面的长度单位。沿两个方向求导后叉乘，

$$
(1,0,h_u)\times(0,1,h_v)=(-h_u,-h_v,1).
$$

地面向右升高，垂直于坡面的法线就向左偏，负号的方向也对得上。

离散高度图里用相邻纹素的高度差除以表面距离来近似导数。比如沿切线走 2 毫米，高度从 1 毫米升到 2 毫米，另一个方向不变，就得到 $h_u=0.5,h_v=0$。若存的是相对灰度，要先乘高度尺度，还得知道每个纹素在两个方向各有多宽，才能确定[课件中的比例系数](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=17)。

#### 切线空间法线贴图

法线贴图（normal map）可以直接存这个方向。常见的切线空间法线贴图把各分量从 $[-1,1]$ 编到 $[0,1]$。平坦处的 $(0,0,1)$ 编码后是 $(0.5,0.5,1)$，这就是法线图大面积呈蓝紫色的原因。

读取时对每个通道做逆变换 $2c-1$。设解码后的三个分量为 $(a,b,c)$，局部切向轴和法线分别为 $\mathbf T,\mathbf B,\mathbf N$。将 $a\mathbf T+b\mathbf B+c\mathbf N$ 归一化后，就得到用于着色的法线。

RGB 在这里只是存放三个数的通道。若把 $(0.5,0.5,1)$ 当成[普通 sRGB 颜色](#线性光照与-srgb-编码)先转到线性空间，两个 0.5 会变成约 0.214。再做 $2c-1$，平坦的地方就读出了两个约为 $-0.572$ 的倾斜分量。

#### 从三角形的 UV 求切线基

贴图里的水平方向对应三维表面上的哪个方向？设 $\mathbf p_u,\mathbf p_v$ 分别为 $u,v$ 增加一个单位时在表面上的位移。在同一块线性展开的三角形里，从 A 沿两个参数方向走到 B 或 C，分别有

$$
\begin{aligned}
B-A&=\Delta u_1\,\mathbf p_u+\Delta v_1\,\mathbf p_v\\
C-A&=\Delta u_2\,\mathbf p_u+\Delta v_2\,\mathbf p_v
\end{aligned}
$$

解出 $\mathbf p_u,\mathbf p_v$ 后，去掉 $\mathbf p_u$ 沿表面法线的分量并归一化，得到 $\mathbf T$。再用 $\mathbf N\times\mathbf T$ 构造另一根轴，参照 $\mathbf p_v$ 判定是否需要反号，尤其是镜像展开的 UV。若三个 UV 共线，两条方程无法确定两根独立的轴。

回到第 9 讲的三角形，UV 分别为 $(0,0),(1,0),(0,1)$。方程右边正好各自只剩一项，解出来是

$$
\begin{aligned}
\mathbf p_u&=B-A=(4,-2,-4),\\
\mathbf p_v&=C-A=(0,2,0).
\end{aligned}
$$

两个向量的点积为 $-4$。贴图中水平和竖直的两根轴到了三维里，已经不再垂直。第一根归一化得到 $\mathbf T=(2,-1,-2)/3$。沿用面法线 $\mathbf N=(1,0,1)/\sqrt2$，叉乘得到的第二根轴为 $(1,4,-1)/(3\sqrt2)$。它和 $\mathbf p_v$ 点积为正，朝向也对上了。

把平坦法线 $(0,0,1)$ 代回去，解码结果应该恰好是 $\mathbf N$，与三角形在贴图里转了多少度无关。

#### 位移映射

位移映射（displacement mapping）用高度真正改变表面位置，例如沿法线移动顶点。这时网格的采样密度就成了限制。

例如一个正方形只用两个三角形表示，高度图在四角都是 0，中央有一个小山包。只查四个顶点再移动它们，四个位置全没变，侧面看仍是一块平板。要让山包出现在轮廓上，至少得让几何采样点落到它覆盖的区域内。把高度图从 512 像素加到 4,096 像素，本身不会增加顶点。

![同一张高度图分别用于扰动法线和移动表面，右边球体外轮廓出现真实起伏](/images/game101/10-geometry/p18-silhouette.png)
*先挡住球的内部，只看球和背景的分界。左边仍然是圆，右边的边界已经起伏。 [第 10 讲 · p.18](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=18)*

### 遮挡贴图与三维纹理

纹理里还可以存预先算好的遮挡。比如鼻翼和脸颊的交界处，朝外看能见到的环境比较少，环境光遮蔽（AO）贴图就在这里偏暗。把灯移到另一边，鼻子投下的阴影会移动，烘焙好的 AO 却不会跟着移动。

![人脸的普通着色、展开的环境光遮蔽贴图和乘上遮蔽后的结果](/images/game101/10-geometry/p20-ao.png)
*比较眼窝、鼻翼和下巴。中间这张灰度图刻画的是周围几何造成的遮挡。 [第 10 讲 · p.20](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=20)*

坐标也可以有三个分量。[给大理石做纹理](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=19)时，用物体内部的 $(x,y,z)$ 查询同一个三维函数，切开后，新露出的截面自然也有花纹。[体数据](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=21)则可以在每个体素里记录密度，渲染时沿视线读取许多层。

还可以直接用[噪声函数](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=19)生成纹理。让低频噪声扭动一组平行色带，再叠加高频小变化，就能得到大理石弯曲的细纹。这里选哪个坐标系很重要。用物体坐标取样，搬动石头时花纹跟着走。用世界坐标取样，石头会穿过固定的纹理场，看起来像花纹在表面流动。

### 隐式表示与显式表示

给定一个空间点，判断它是否在球内。再反过来，给出一个恰好在球面上的点。几何表示换一下，这两件事的难易程度就对调了。

#### 隐式表示

单位球面是一个[代数曲面](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=43)。先定义函数

$$
F(x,y,z)=x^2+y^2+z^2-1
$$

取 $F=0$ 得到球面。代入 $P=(1,0.1,0)$ 得到 $0.01$，在球外。反过来，随便给定 $x,y$ 再去解 $z$，可能有两个解，也可能一个都没有。[把球换成圆环](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=34)，找分布均匀的表面点就更麻烦。

#### 显式表示

可以直接列出点和连接关系，也可以用参数生成点。例如用极角 $\theta$ 和方位角 $\phi$ 描述单位球面。

$$
\mathbf p(\theta,\phi)=
\begin{bmatrix}
\sin\theta\cos\phi\\
\sin\theta\sin\phi\\
\cos\theta
\end{bmatrix}
$$

等间隔取经纬度时，每个纬圈的点数一样，周长却从赤道向两极逐渐减小，采样点自然集中在两极附近。

用参数方程取表面点很方便，但检验一个给定空间点是否在一般参数曲面上，往往还得反求两个参数。一个模型用哪种表示，取决于更常做哪一类查询。

### 有符号距离与几何布尔运算

同一个球面也可以写成 $D(\mathbf x)=\|\mathbf x\|-1=0$。沿半径走到离球心 3 个单位的地方，$F=8$，$D=2$。最近的球面离我们只有 2 个单位。两个函数的零点和正负号都相同，只有后者的绝对值恰好等于到表面的最短距离。这种函数叫**有符号距离函数**（SDF）。

再看 $P=(1,0.1,0)$。它到球面的距离是 $\sqrt{1.01}-1\approx0.005$。$F(P)=0.01$ 的符号能判断内外，却不能当作安全的步长。沿半径向内走 0.01，就已经穿过球面了。

约定内部为负。一个点要落在两个实体的并集里，只需至少有一个函数值为负，所以可以取较小值。交集要求两者都在内部，取较大值。把 B 的符号翻转再求交，就能从 A 中挖去 B。

![圆柱和球用并、交、差三种布尔运算构造出三个实体](/images/game101/10-geometry/p44-csg.png)
*想象在球心放一个探针，依次判断它是否属于三个结果。这个过程就是构造实体几何（CSG）。 [第 10 讲 · p.44](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=44)*

$$
\begin{aligned}
F_{A\cup B}&=\min(F_A,F_B)\\
F_{A\cap B}&=\max(F_A,F_B)\\
F_{A\setminus B}&=\max(F_A,-F_B)
\end{aligned}
$$

即使 $F_A,F_B$ 都是精确的 SDF，合并后的结果也未必仍是精确距离。只看一维，两个区间为 $[-3,1]$ 和 $[-1,3]$。原点到各自最近的边界都只有 1，两个有符号距离取最小值仍是 $-1$。并集却是 $[-3,3]$，正确距离为 $-3$，因为原来离原点最近的两条边界都藏到了并集内部。

### 距离场插值与等值面

[课件先让一条竖直边界从左向右移动](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=46)。把画面横坐标记成 $x\in[0,1]$。开始时左边 $1/3$ 被填满，结束时左边 $2/3$ 被填满。若只存 0 和 1 两种内外标记，取两帧的平均，中间整段都变成 0.5。哪一个位置是新边界，仍然说不清楚。

换成有符号距离，两个场分别是 $D_0=x-1/3$ 和 $D_1=x-2/3$。时间走到比例 $t$ 时，

$$
\begin{aligned}
D_t(x)&=(1-t)D_0(x)+tD_1(x)\\
&=x-(1+t)/3
\end{aligned}
$$

令它等于 0，边界恰好在 $x=(1+t)/3$。当 $t=1/2$，解出来就是画面正中央。推广到下面的图，给空间里每个位置都做这种混合，再找混合场的零点。一般形状混合后未必仍是精确距离场，也不保证每个表面点都匀速移动。

![圆与方形的距离场逐渐混合，零等值线从两个分量变为一个，再趋近圆形](/images/game101/10-geometry/p47-sdf.png)
*留意中间的几步。原来分开的两块连在了一起，过程中没有指定哪个顶点应该连向谁。 [第 10 讲 · p.47](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=47)*

#### 网格上的等值面

等值面（level set）是函数取同一个值的所有位置。[CT 数据](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=50)可以按给定阈值提取表面，[液体](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=51)可以用零等值面跟踪界面。两滴水合在一起时，连通关系会随着函数值变化。

网格顶点上没有一个样本恰好为 0，也能找出零等值面。[课件里的标量网格](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=49)第三行有两个相邻值 $-0.10$ 和 $+0.10$，沿边线性插值得到的零点在正中间。下一行的 $-0.05$ 和 $+0.10$ 则把零点放在距左端 $1/3$ 的地方。连接这些过零点，二维里得到轮廓，三维里得到小片曲面。

若想提取值为 $c$ 的界面，先把所有样本减去 $c$ 即可。不过，网格一条边的两端同号时，内部即使穿过两次边界也可能完全漏掉，细节仍然受网格分辨率限制。

#### 分形

课上还举了[分形](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=52)的例子。反复应用简单的生成规则，可以得到在不同尺度上呈现相似结构的复杂边界。描述这个形状很简短，求交和绘制却可能很费事。

## 第 11 讲 · 几何（曲线与曲面）

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf)

### 点云、网格与拓扑

把不同角度拍到的人脸深度反投影回三维空间，每个像素再带上 RGB，就得到一组带颜色的点。即使每个点的位置和颜色都量得很准，点和点之间应该怎么连，仍然不确定。

![离散的红蓝点经过不同处理，形成连续或平滑的表面](/images/game101/11-curves-surfaces/p7-pointcloud.png)
*一组点之间，可能有不止一种补法。 [第 11 讲 · p.7](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=7)*
![同一个圆柱形物体的光滑着色和多边形线框](/images/game101/11-curves-surfaces/p8-mesh.png)
*网格明确指定了哪些顶点围成同一个面。 [第 11 讲 · p.8](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=8)*

比如嘴唇快要闭合时，跨过唇缝的两个点，可能比同一片嘴唇上的邻点还近。按欧氏距离连边，很容易把上唇和下唇缝在一起。一旦张嘴，问题就很明显了。

在三角网格里，顶点坐标描述形状，面片索引记录连接关系。做表情时可以只更新坐标，保留上唇和下唇各自的邻接关系。两个点在空间里只差一毫米，沿网格边走却可能要绕过整个嘴角。下一讲做细分时，参与平均的邻居也由这些连接关系决定。

#### OBJ 中的位置、纹理坐标与法线

[课件给出的 OBJ 文件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=9)里，`v` 是位置，`vt` 是纹理坐标，`vn` 是法线，`f` 列出面上每个角的索引。三套正索引分别从 1 开始计数。

例如 `f 1/1/1 2/2/1 3/3/1`，三个角各自有一个位置和 UV，却共用第 1 根法线。把最后两组对调，按顶点绕序叉乘出来的几何法线翻转了，文件里指定的着色法线并不会自动翻转。

相邻两张面中还可能分别出现 `3/7/2` 和 `3/12/2`。两处指向同一个位置 3 和法线 2，却有不同的纹理坐标。把一张纸卷成圆筒，左右边在三维里贴到了一起，在贴图里仍是两条相距很远的边。读模型时只按位置编号去重，就可能把 UV 接缝合掉。

### Bézier 曲线与 de Casteljau 算法

[相机轨迹](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=11)用参数表示三维位置。[动画曲线](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=12)可以用横轴表示时间、纵轴表示关节转角，斜率就有了角速度的含义。[字体轮廓](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=13)只关心笔画经过的位置，曲线从头到尾描得快一点或慢一点，字形不变。后面区分几种连续性时，这个差别很重要。

给定四个控制点 $P_0,P_1,P_2,P_3$。只用线段上的线性插值就能构造一条三次曲线。

$$
\operatorname{lerp}(A,B,t)=(1-t)A+tB
$$

现在把这个操作同时用在三条控制边上，得到三个点。把这三个点再连起来，重复同样的动作，得到两个点。最后再插一次，只剩一个点 $B(t)$。整个过程中，每一层用的是**同一个 $t$**。

![四个控制点逐层插值得到三个点、两个点和曲线上的一个点](/images/game101/11-curves-surfaces/p22-casteljau.png)
*蓝线上的点来自最后一次线性插值。它所在的那条短线段还给出了曲线在这里的切线方向。 [第 11 讲 · p.22](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=22)*

取 $t=1/2$，每一步都在取中点。连续三次就得到

$$
B(1/2)=\frac{P_0+3P_1+3P_2+P_3}{8}
$$

参数 $t=1/2$ 时，中间两个控制点各占 $3/8$。曲线通常不会经过这两个控制点，此时也未必恰好走完一半弧长。

沿着[图中的三层连线](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=23)算一个具体的弧顶。取四个控制点 $(0,0),(0,2),(4,2),(4,0)$，每一层只把相邻的两个点配对。

| 层数 | $t=1/2$ 时得到的点 |
| --- | --- |
| 第一层 | $(0,1)$、$(2,2)$、$(4,1)$ |
| 第二层 | $(1,1.5)$、$(3,1.5)$ |
| 第三层 | $(2,1.5)$ |

控制折线的上边在 $y=2$，曲线最高处却只到了 $y=1.5$。另外，第二层两个点恰好在一条水平线上。最后一次插值用到的那条线，也给出了这里的切线方向。

#### 曲线细分

在[课件的插值图](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=23)里，从 $P_0$ 出发，每层都取最左边的点，依次得到 $(0,0)$、$(0,1)$、$(1,1.5)$、$(2,1.5)$。把它们当成一组新的控制点，画出的正好是原曲线的前半段。从弧顶沿每层最右边的点倒着走到 $P_3$，就得到后半段的四个控制点。

用一个点验证。左半段新曲线的参数从 0 走到 1，对应原曲线从 0 走到 $1/2$。在新曲线上取 $t=1/2$，按 $1,3,3,1$ 加权得到 $(0.625,1.125)$。回到原来的四个点取 $t=1/4$，落点完全相同。继续这样对分，控制折线就会越来越贴近原曲线。

### 伯恩斯坦基函数

上面的 $1,3,3,1$ 和二项式展开的系数一样。每次插值给左端乘 $1-t$，右端乘 $t$。从最后一层倒着走到 $P_1$，三步里要向右选一次，向左选两次，有三种走法。把所有路径的系数加起来，

$$
\begin{aligned}
B(t)={}&(1-t)^3P_0\\
&+3(1-t)^2tP_1\\
&+3(1-t)t^2P_2\\
&+t^3P_3
\end{aligned}
$$

推广到 $n$ 次曲线，就得到[伯恩斯坦基函数](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=27)。

$$
\begin{aligned}
w_i(t)&=\binom ni(1-t)^{n-i}t^i\\
B(t)&=\sum_{i=0}^n w_i(t)P_i
\end{aligned}
$$

把所有权重加起来，相当于展开 $[(1-t)+t]^n=1$。当 $0\le t\le1$ 时，每个权重还都非负，曲线只能落在控制点的凸包里。

现在只把 $P_1$ 向上移 8 个单位。两端点的位置不变，$t=1/2$ 的地方抬高了 $8\times3/8=3$。更靠近起点的 $t=1/3$ 处却抬高了 $8\times4/9\approx3.56$。同一个控制点对整段都有影响，影响最大的地方也未必在正中间。

#### 仿射不变性

第 3 讲的线段插值和这里有个共同点，权重和都是 1。设 $T(P)=AP+\mathbf b$，代入后有

$$
\begin{aligned}
\sum_i w_i T(P_i)
&=\sum_i w_i(AP_i+\mathbf b)\\
&=A\sum_i w_iP_i+\mathbf b\\
&=T\left(\sum_i w_iP_i\right)
\end{aligned}
$$

所以只变换控制点，再用它们生成曲线，与逐点变换整条曲线的结果相同。平移、旋转、缩放和错切都满足这个性质。

透视投影也可以这样处理吗？[第 9 讲](#透视投影下的中点)的 AB 线段就是最简单的一次 Bézier 曲线。取 $t=1/2$，先插值再投影，横坐标是 5。先投影两个端点再插值，横坐标却是 4。做了透视除法，同一个参数对应的点已经对不上了。

### 端点切向量

对上面的三次多项式逐项求导，再把相邻控制点放在一起。记 $\Delta_i=P_{i+1}-P_i$，整理后得到

$$
\begin{aligned}
B'(t)/3={}&(1-t)^2\Delta_0\\
&+2t(1-t)\Delta_1+t^2\Delta_2
\end{aligned}
$$

右边是以三条控制边向量为控制量的[二次 Bézier 曲线](https://pages.mtu.edu/~shene/COURSES/cs3621/NOTES/spline/Bezier/bezier-der.html)。代入 $t=0,1$，直接得到[两根端点切向量](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=15)。

$$
B'(0)=3(P_1-P_0),\qquad B'(1)=3(P_3-P_2).
$$

弧顶的例子里，三条边依次是 $(0,2),(4,0),(0,-2)$。中间时刻的竖直分量抵消，得到 $B'(1/2)=(6,0)$，与 de Casteljau 最后一次插值时那条水平线方向一致。

如果 $P_1=P_0$，起点导数就是零向量。让相机按这个参数运动，它会从静止开始。仅凭零向量判断不了出发方向，还得看后面的控制点。

### 曲线连接处的连续性

拖动一条高次 Bézier 曲线的某个控制点，整条曲线都可能跟着变化。想局部调整轮廓，常把多段低次曲线拼在一起。设两段三次 Bézier 曲线的控制点分别为 $P_0,\ldots,P_3$ 和 $Q_0,\ldots,Q_3$，各自参数范围为 $[0,1]$。

- $C^0$ 要求 $P_3=Q_0$，接点位置重合。
- 在此基础上，非零切向量同向就是 $G^1$ 连续。描边看不出折角，沿曲线运动时速度大小仍可能突变。
- $C^1$ 要求两侧一阶导数也相同，即 $3(P_3-P_2)=3(Q_1-Q_0)$。

![两段三次曲线在红色端点相接，左右两个相邻控制点到接点的距离相等](/images/game101/11-curves-surfaces/p38-continuity.png)
*两段用时相等时，接点两边的控制柄共线、反向、等长，才能让速度也接上。 [第 11 讲 · p.38](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=38)*

局部参数下已经满足 $C^1$，相机经过接缝为什么还会突然加速？还要看曲线参数和时间的关系。设两边控制柄都长 2，两侧对局部参数的导数大小都是 6。第一段走 2 秒，第二段只走 1 秒，且各段参数随时间匀速变化，那么实际速度就从每秒 3 个单位跳到了 6 个。想让速度也连续，第二段的起始控制柄就得缩短到 1。[关键帧动画](#关键帧与运动曲线)里要特别留意时间间隔。

[B 样条](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=40)让一个控制点只影响有限的参数区间。编辑一小段轮廓，不必牵动远处的形状。NURBS 又引入权重，可以精确表示圆弧等圆锥曲线。

### 双三次 Bézier 曲面

把 16 个控制点排成 $4\times4$。先固定 $u$，在每一行的四个控制点上做一次三次 Bézier 求值，得到四个点。再把它们当作一条新曲线的控制点，用 $v$ 求一次，便得到曲面上的 $S(u,v)$。

![黑色控制网下方是双三次 Bézier 曲面片](/images/game101/11-curves-surfaces/p44-patch.png)
*16 个控制点决定了这一整片曲面。 [第 11 讲 · p.44](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=44)*
![四行曲线各取一个点，这些点又定义了一条蓝色曲线](/images/game101/11-curves-surfaces/p48-patchsample.png)
*固定一个参数，问题就退回到求一条曲线。 [第 11 讲 · p.48](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=48)*

两个方向的基函数分别记作 $B_i(u)$、$B_j(v)$。第一个下标对应 $u$，第二个下标对应 $v$，两轮求值合起来为

$$
S(u,v)=\sum_{j=0}^3 B_j(v)
\sum_{i=0}^3 B_i(u)P_{ij}
$$

每个控制点的权重是 $B_i(u)B_j(v)$，交换求和顺序不会改变结果。固定一个参数就得到一条曲线。在两个偏导不共线的地方，$\partial_u S\times\partial_v S$ 给出了法线方向。

一次三次曲线求值用了 $3+2+1=6$ 次向量插值，求一个曲面点要做四次行求值和一次列求值，总共 30 次。固定 $u$ 沿着 $v$ 连续取很多个点时，前面四次行求值的结果可以复用。这也是[图中那条移动曲线](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=48)的四个控制点。

例如取 $u=v=1/2$，两个方向的权重都是 $(1,3,3,1)/8$。角上的点只占 $1/64$，中间四个点各占 $9/64$。只抬高一个控制点时，观察曲面中心移动了多少，就能判断两次插值的权重有没有乘对。

#### 曲面片的拼接

令左侧曲面取 $u=1$、右侧曲面取 $u=0$，两边沿 $v$ 的控制点顺序一致。此时两重求和都只剩一条边上的四个控制点。两片共用这四个点，边界曲线就完全重合。只让两端的角点重合，中间仍可能张开。

沿着边看，两边有同一条切线。跨过边去看，左边最后两列和右边最前两列之间的差向量又决定了各自的横向切线。它们若让两侧的切平面折出一个角，法线就会跳变。即使一个像素的缝都找不到，光照也会把接缝显出来。这和两段曲线位置连续、切向却不同是同一个问题。

#### 用 UV 同时表示位置和颜色

人脸重建里用到的 UV 位置图，和前面学的纹理映射正好能放在一起理解。只看某一对 $(u,v)$，在颜色贴图里取到的是 RGB，在参数曲面上求到的是 XYZ。把两者按同一套 UV 离散化，就能在同一个有效像素读到鼻尖在哪里、它是什么颜色。

但沿着圆筒的接缝走一圈，二维图的最左列和最右列也可能连在一起。反过来，贴图里挨着的两块区域，可能分别属于耳朵和脸颊。**XYZ 图存了位置，哪些像素有效、哪些点应该连成面，还得看参数化时留下的对应关系。**

## 第 12 讲 · 网格处理与阴影图

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf)

### Loop 细分

每条边各取一个中点，连起来，三角形的面数变成了原来的四倍。可把线框关掉，模型的轮廓一点都没变。四个小三角形还铺在原来那个大三角形上。

所以细分有两件事要做。连边规定了拓扑，顶点的位置才决定曲面能不能变得光滑。Loop 细分里连旧顶点也要动。

![同一张人脸由粗三角形网格经过两次 Loop 细分变得光滑](/images/game101/12-meshes-shadows/p15-loop.png)
*细分后下巴的轮廓平滑了，但粗网格上没有的皱纹也恢复不出来。 [第 12 讲 · p.15](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=15)*

下面只看三角网格的内部，边界和折痕另算。

![两个三角形共用边 AB，对面的顶点分别是 C 和 D](/images/game101/12-meshes-shadows/p13-loopnew.png)
*共享边上的新顶点。 [第 12 讲 · p.13](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=13)*
![中心顶点与周围一圈六个顶点组成一环邻域](/images/game101/12-meshes-shadows/p14-loopold.png)
*度数为 6 的旧顶点。 [第 12 讲 · p.14](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=14)*

**新顶点。** 边 $AB$ 两侧三角形的对顶点为 $C,D$，则

$$
P_{\rm new}=\frac38(A+B)+\frac18(C+D)
$$

假如边 $AB$ 在一条折痕上，两端高度都是 0，两侧的 $C,D$ 高度都是 1。取中点，高度还是 0，按上式新点的高度却是 $1/4$。这个例子就能看出折痕为什么会变钝。

**旧顶点。** 设 $P$ 的一环邻点为 $P_1,\ldots,P_n$，按课件里的规则更新

$$
\begin{aligned}
P'&=(1-nu)P+u\sum_{i=1}^nP_i\\
u&=\begin{cases}
3/16 & n=3\\
3/(8n)& n>3
\end{cases}
\end{aligned}
$$

$n=6$ 时，中心点权重为 $5/8$，六个邻点各占 $1/16$。和 Bézier 曲线一样，权重之和等于 1，平移网格再细分和细分完再平移，结果相同。

#### 细分时的两个细节

新旧顶点的位置都要从同一份旧网格算。算出一个就写回去，后面的顶点读到的就混有新位置，更新顺序会影响最后的形状。

一条边只生成一个新点。封闭三角网格的每条边由两个面共享，所以 $3F=2E$，一轮细分后有 $V'=V+E$ 个点和 $F'=4F$ 个面。拿四面体验算，原来 4 个点、6 条边、4 个面，细分完应该有 10 个点、16 个面。按每个面单独建三个新点会得到 16 个点，哪怕这些点的位置重合，相邻面也已经断开了。

### Catmull–Clark 细分

给每个旧面加一个面点，每条旧边加一个边点，把面点和四周的边点连起来。沿着一个旧顶点看，新的一块面由「旧顶点、边点、面点、边点」围成。于是三角形拆成三个四边形，五边形拆成五个四边形。

![一个四边形被对角线分成了两个三角形，对角线端点各连出五条边](/images/game101/12-meshes-shadows/p16-catmull.png)
*多加一条对角线后，两个端点的度数都从 4 变成了 5。 [第 12 讲 · p.16](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=16)*
![四边形网格中四个紫色点的相邻边数与普通顶点不同](/images/game101/12-meshes-shadows/p18-catmull.png)
*第二轮细分后的四个奇异点。 [第 12 讲 · p.18](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=18)*

图里有个容易漏掉的地方。所有面变成了四边形，顶点的度数却不一定都是 4。

- [第一次细分](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=17)后，对角线两端的旧顶点仍然各连 5 条边。两个三角形各产生一个度数为 3 的面点。
- 内部边点都连着两个旧顶点和两个面点，度数为 4。
- 第二轮开始时全是四边形，新增的面点也都是 4 度。以后再细分，始终是图中这四个奇异点。

#### 顶点位置

面点取旧面各顶点的平均，内部边点取两端点和两侧面点的平均。令 $F$ 为相邻面点的平均，$R$ 为相邻旧边中点的平均。对度数为 4 的内部顶点，有

$$
P'=\frac{F+2R+P}{4}
$$

$R$ 里用的是**旧边中点**。如果换成刚算出来的边点，相邻面的影响就重复算进去了。

将[更新式](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=20)用在规则方格的中央。若只有中心点的高度为 1，其余点都为 0，四个面点的高度便都是 $1/4$，四条旧边中点的高度都是 $1/2$。更新后的中心高度为 $(1/4+1+1)/4=9/16$。每轮都会重新分配这个突起。需要明确保留下来的棱线，可以给边指定[折痕规则](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=21)，让沿棱线和跨棱线的平滑有所区别。

#### 立方体的角点

图里的奇异点不能直接套度数为 4 的公式。对有 $n$ 条邻边的内部顶点，[一般的更新规则](https://mathworld.wolfram.com/Catmull-ClarkSubdivision.html)是

$$
P'=\frac{F+2R+(n-3)P}{n}
$$

拿一个中心在原点、边长为 2 的立方体试试。顶点 $(1,1,1)$ 连着三条边，相邻面点就是三个面的中心。只看 $x$ 坐标，三个面点分别为 $1,0,0$，三条旧边的中点分别为 $0,1,1$。于是

$$
x'=\frac{1/3+2\times 2/3}{3}=\frac59
$$

由对称性，第一轮后角点移到了 $(5/9,5/9,5/9)$。立方体变圆了，八个角的度数仍然是 3。

### 网格简化与二次误差度量（QEM）

简化一张人脸网格时，如果每次挑最短的一条边删掉，鼻尖可能比脸颊更早被削平。脸颊附近的三角形接近共面，哪怕边稍长，合并它们对外形的影响也可能更小。

一次[边折叠](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=25)把两个端点合成一个点。新点离原来那些三角形所在的平面有多远，可以用来度量这次折叠的代价。

![折线局部用平均点或最小二次误差点替代，两个结果离原来直线的距离不同](/images/game101/12-meshes-shadows/p26-quadric.png)
*左边直接取平均，右边希望新点尽量贴近原来的那些直线。在三维里，对应的约束来自相邻面的平面。 [第 12 讲 · p.26](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=26)*

把相邻面的平面方程写成 $\mathbf n_i\cdot\mathbf x+d_i=0$。法线归一化以后，左边就是新点到平面的带符号距离。距离平方之和就是二次误差度量。

$$
E(\mathbf x)=\sum_i(\mathbf n_i\cdot\mathbf x+d_i)^2
$$

这个误差有个很直观的性质。在一整块平面上，点沿平面移动多远，误差都能是零。在折痕上，只有沿交线移动才能同时贴着两个面。

例如折痕两侧的平面为 $x=0$ 和 $z=0$，则 $E=x^2+z^2$。候选点 $(0,2,0)$ 的误差为 0，$(0.1,0,0.1)$ 的误差为 0.02。前者离原点远得多。光靠这个误差，确实没法保证轮廓、接缝和三角形质量。

#### 折叠后的误差累积

把平面参数竖着拼成 $\mathbf p_i=(\mathbf n_i^\top,d_i)^\top$，新点写成齐次坐标 $\bar{\mathbf x}=(\mathbf x^\top,1)^\top$。一个平方项就能写成

$$
(\mathbf p_i^\top\bar{\mathbf x})^2
=\bar{\mathbf x}^\top(\mathbf p_i\mathbf p_i^\top)\bar{\mathbf x}
$$

因此可以先给每个顶点存一个 $4\times4$ 的对称矩阵 $Q=\sum_i\mathbf p_i\mathbf p_i^\top$。尝试合并 A、B 时，取 $Q_A+Q_B$，两个端点原来承担的平面约束就都在了。合并后新点继承这个矩阵，后续折叠仍然记得已经消失的面。

把 $\bar{\mathbf x}^\top Q\bar{\mathbf x}$ 展开为 $\mathbf x^\top A\mathbf x+2\mathbf b^\top\mathbf x+c$。对位置求导，令梯度为零，最优位置满足

$$
A\mathbf x=-\mathbf b
$$

平面上有一整片位置的误差都是 0，折痕上也有一整条线的解。遇到这种没有唯一解的情况，[Garland 和 Heckbert](https://www.cs.cmu.edu/~garland/Papers/quadrics.pdf#page=3)还会尝试在原边上找最优点，必要时比较两个端点和中点。

用最小堆维护候选边的代价，每次折叠误差最小且不会导致翻面或破坏拓扑的边，再更新受影响的邻边。第一次排第二的边，第二次未必还该选。这是一个贪心算法。

### 网格正则化

![牛头两侧网格的面数相同，右边的三角形分布更均匀](/images/game101/12-meshes-shadows/p9-regularize.png)
*没有增加面数，脸颊上细长的三角形已经少了很多。 [第 12 讲 · p.9](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=9)*

看牛脸上一对共边的三角形。若它们落在同一平面，合起来是凸四边形，就可以把公共边换成另一条对角线，这个操作叫**翻边**。顶点没动，仍是两个面，盖住的区域也完全相同。换边后如果最小角变大，原来细长的三角形就得到了改善。

到了曲面上，四个点往往不共面。选哪条对角线会改变两片三角形拼出的表面，翻边时也要留意折痕和边界。网格正则化希望在尽量保留原来形状的前提下，让三角形的大小和形状更均匀。

### Shadow Mapping

[第 6 讲](#深度测试与-z-buffer)的 Z-Buffer 存的是相机最先看到的表面。把相机换成光源，仍然做同样的深度测试，就知道光先照到了哪里。

以台灯下的桌面为例。相机能看见桌上的点 $P$，灯和 $P$ 之间却可能隔着一本书。判断这个点是否在阴影里，需要渲染两遍。

1. 从光源出发渲染，记录每个采样位置最先看到的深度，得到阴影图（shadow map）。
2. 从相机出发找到可见点 $P$。把 $P$ 变换到**光源的裁剪空间**，做齐次除法和坐标映射，得到查表位置和光源视角下的深度。
3. 若深度随距离增大，且 $z_L(P)>D_L(u,v)+\varepsilon$，说明沿这条光线还有更近的表面，$P$ 收不到这盏灯的直射光。

![相机看到的表面点也恰好是光源沿橙色射线看到的第一个交点](/images/game101/12-meshes-shadows/p36-lit.png)
*橙线两端之间没有遮挡。两次得到的光源深度一致。 [第 12 讲 · p.36](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=36)*
![从光源到相机可见点的红线先穿过另一块表面](/images/game101/12-meshes-shadows/p37-blocked.png)
*沿红线往下看，先碰到的点更近，下方的点落在阴影里。 [第 12 讲 · p.37](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=37)*

这里容易把两次渲染的深度直接拿来比较。实际上，**两者必须是光源视角下、按同一方式编码的深度**。只挪相机，桌上的点在相机空间里的深度会变，影子却不应该跟着跑。

#### 从世界坐标到阴影图

假设已经插值得到世界坐标 $P$，用光源自己的视图和投影矩阵计算

$$
\mathbf q=P_LV_L
\begin{bmatrix}P\\1\end{bmatrix}
$$

若光源的三个 NDC 坐标范围都是 $[-1,1]$，存图时又都线性映到 $[0,1]$，就先做 $\mathbf a=\mathbf q_{xyz}/q_w$，再取 $(u,v,z_L)=(\mathbf a+\mathbf 1)/2$。

若光源的投影矩阵已经把深度映到了 $[0,1]$，就只变换 $u,v$。深度越大越近的投影还要反过来比较。

例如 $\mathbf q=(1,-1,0.8,2)$，按前一种映射得 $(0.75,0.25,0.7)$。前两个数负责定位阴影图上的纹素，最后一个数才拿去和书在该纹素处的深度 0.3 做比较。$0.7>0.3$，桌面被书挡住了。

若点在这张图覆盖的视野外，边缘纹素不能回答它是否可见。让点光源照向四面八方时，可以像立方体环境贴图那样分六个方向记录深度。

#### 深度偏移

阴影图分辨率有限，一个纹素可能覆盖一小块斜面。查询点和记录点稍有偏差，就可能把表面自己当成遮挡物（Shadow Acne）。

如果查到的深度是 0.400，实际算出 0.402，偏移 0.003 就能让这个点通过测试。但假如书和桌面的深度恰好也只差 0.002，同一个偏移就会漏掉真实的遮挡，影子看起来离开了物体（Peter Panning）。

### 本影与半影

![点光源和面光源下的物体投影，以及本影、半影的形成示意](/images/game101/12-meshes-shadows/p46-penumbra.png)
*从半影里的一个点望回去，光源只露出一部分。 [第 12 讲 · p.46](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=46)*

点光源对一个点只有可见和不可见两种情况。面光源则可能整盏灯都被书挡住（本影），也可能只露出一部分（半影）。书贴着桌面时，阴影边缘清楚，书抬起来后半影逐渐变宽。在整张图上用同一个模糊半径就很难做到这一点。

能看到一半的灯，就能收到一半的光吗？把灯分成许多小块，每一块的距离、朝向都可能不同。应该把可见部分的光照贡献累加起来。只有各块对桌面贡献差不多时，才适合直接乘上可见面积的比例。

## 第 13 讲 · 光线追踪（基本原理）

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf)

### 光线投射（Ray Casting）

光栅化从三角形出发，算它覆盖了哪些像素。光线投射恰好反过来。从像素中心往场景里看，沿这条视线离相机最近的表面在哪里？

现实中光从灯传到眼睛。要是照着这个顺序从灯泡往四面八方发光线，最后恰好穿过镜头、落进指定像素的只有极少数。从眼睛出发，就能直接指定想算哪个像素。

这里用到了[几何光学的几个假设](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf#page=8)。光在均匀介质里沿直线传播，两条光路相交时互不影响。对于普通的互易材料，从灯到桌面再到眼睛的光路也可逆。我们沿反方向找路径，算颜色时仍然算灯照到桌面、桌面反射进眼睛的光。

![针孔相机经过成像面上一点发出射线，射线命中球体，交点再朝光源检查遮挡](/images/game101/13-ray-tracing/p12-primary.png)
*从眼睛到球面，确定相机看见谁。从球面到灯，确定这盏灯能否照到它。 [第 13 讲 · p.12](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf#page=12)*

#### 用光线求交验算透视校正

[第 9 讲](#透视校正插值)留给我的疑问是，明明在屏幕上插值，怎么保证算出来的颜色对应三维表面上的那个点？这里正好可以直接在三维空间里求一次交，不用任何透视校正，看两边算出来的权重是否一样。

还是那块 $8\times8$ 的屏幕，像素中心 $p=(3.5,3.5)$。反过来做视口变换，得到的 NDC 横纵坐标都是 $3.5/4-1=-1/8$。近平面距离为 1，视场角为 $90^\circ$，所以视线穿过相机空间的 $(-1/8,-1/8,-1)$。

用原点 $\mathbf o$、方向 $\mathbf d$ 和参数 $t$ 表示射线。

$$
\mathbf r(t)=\mathbf o+t\mathbf d,\qquad t\ge 0
$$

在这个例子里 $\mathbf o=\mathbf 0$。为了方便验算，先不把 $\mathbf d=(-1/8,-1/8,-1)$ 归一化。现在 $t$ 恰好等于轴向深度。若把方向归一化，$t$ 才是沿光线走过的实际距离。

相机空间里的三个顶点是 $A=(-1,-1,-2)$、$B=(3,-3,-6)$ 和 $C=(-1,1,-2)$。两条边的叉积为 $(8,0,8)$，平面的法线可以取 $(1,0,1)$。平面经过 A，方程为 $x+z=-3$。把光线代进去，解得

$$
-\frac t8-t=-3\quad\Rightarrow\quad t=\frac83
$$

交点为 $(-1/3,-1/3,-8/3)$。落在平面上还不够，要检查它是否也落在三条边之间。把交点写成 $A+u(B-A)+v(C-A)$，比较前两个分量。

$$
\begin{aligned}
-1/3&=-1+4u\\
-1/3&=-1-2u+2v
\end{aligned}
$$

解得 $u=1/6$、$v=1/2$、$1-u-v=1/3$。三个权重均非负，交点在三角形内。

| 算法 | A | B | C |
| --- | ---: | ---: | ---: |
| 屏幕重心坐标 | $1/4$ | $3/8$ | $3/8$ |
| 除以各点深度再归一化 | $1/3$ | $1/6$ | $1/2$ |
| 空间中直接求交 | $1/3$ | $1/6$ | $1/2$ |

最后两行完全一致。透视校正把屏幕上的面积比换回了三维三角形上的面积比。

还有个巧合。这里的 $(u,v)$ 和[第 9 讲](#透视校正插值)算出的纹理地址都是 $(1/6,1/2)$。求交里的 $u,v$ 其实是两条边的系数，恰好那时三个顶点的 UV 取了 $(0,0),(1,0),(0,1)$。换一套 UV，交点和重心坐标都不变，纹理地址就变了。

### 局部着色与递归光线追踪

上面这次验算正好补上了[第 7 讲](#局部着色与光线追踪)的一个细节。光栅化和主光线求交找到了同一个点，连插值法线、查纹理用的权重也一样。给定相同的光照和材质，两边代入 Blinn–Phong，自然能算出相同的颜色。

但「只追踪一次」还有另一种理解。假如眼前是一面镜子，主光线只告诉我看到了镜面上的哪个点。要知道这个点映出的是窗户还是墙，还得沿反射方向再找一次交点。光在镜面上只反射了一次，程序却已经求了两次交。

#### Whitted 式递归光线追踪

![主光线命中球后分出反射光线和折射光线，多个交点分别向灯发出阴影光线](/images/game101/13-ray-tracing/p18-recursive.png)
*蓝线继续寻找其他表面的贡献，虚线只需要查清通往光源的那一段有没有被挡住。 [第 13 讲 · p.18](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf#page=18)*

在每个交点计算局部光照，遇到光滑的反射或折射表面就递归发射新的光线。

- **主光线**找相机首先看见的表面。
- **阴影光线**判断交点和光源之间的可见性。灯后面的墙不会挡住灯。
- **次级光线**查询反射、折射方向的入射光。两条路径的贡献取决于材质和角度，通常不能各取一半。

对着一只玻璃球看，主光线先碰到前表面。一条反射光线向房间里走，另一条折射光线进入玻璃。后者碰到后表面，又可能透出去或在球内反射。[图中一根根分出的射线](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf#page=16)构成了一棵树。先算出更深处返回的光，再乘上沿途各个界面的权重，逐层加回到相机。

只看一个颜色通道。局部项为 0.1，反射和透射分支分别返回 0.8 和 0.2，分支权重取 0.25 和 0.6，这一层便返回 $0.1+0.25\times0.8+0.6\times0.2=0.42$。射线没打中物体时可以查环境光，达到深度上限时则截掉更远处的贡献。

镜子里能映出画面以外的窗户，但红地毯旁边的白墙依旧算不出泛红。原因是追到漫反射表面就只算了局部光照，没有去找地毯反射来的光。镜面分支递归得再深也补不上这些方向。

### 射线与几何体求交

#### 球面与隐式曲面

把射线代入球面方程 $\|\mathbf o+t\mathbf d-\mathbf c\|^2=R^2$，其中 $\mathbf c$ 是球心，$R$ 是半径。

求[隐式曲面](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf#page=24)的交点时，可以把三维坐标都写成 $t$ 的函数。记 $\mathbf m=\mathbf o-\mathbf c$，把球面方程展开，得到

$$
\begin{aligned}
at^2+bt+c&=0\\
a&=\mathbf d\cdot\mathbf d\\
b&=2\mathbf m\cdot\mathbf d\\
c&=\mathbf m\cdot\mathbf m-R^2
\end{aligned}
$$

判别式小于 0 表示直线错过球，等于 0 表示相切，大于 0 才有两个不同交点。两个实根若都小于 0，球还在相机背后。只有把 $\mathbf d$ 归一化了，才能在二次项前直接写 1。

设球心在 $(0,0,-5)$，半径为 1，从原点沿 $(0,0,-2)$ 发射光线。方程化成 $(5-2t)^2=1$，两个根是 2 和 3，对应离相机 4 和 6 个单位的前后表面。若把起点移到球心，两个根变成 $-1/2$ 和 $1/2$。此时看得见的是离开球体的交点。总取较小的根，就会走到光线背后。

[一般的隐式曲面求交](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf#page=24)也是解一元方程 $f(\mathbf o+t\mathbf d)=0$。即使需要数值求解，主光线选根的原则依然一样，取有效区间里最近的交点。

#### 平面

平面经过 $P_0$，法线为 $\mathbf n$。交点到 $P_0$ 的向量一定和法线垂直，于是

$$
\begin{aligned}
(\mathbf o+t\mathbf d-P_0)\cdot\mathbf n&=0\\
t&=\frac{(P_0-\mathbf o)\cdot\mathbf n}
{\mathbf d\cdot\mathbf n}
\end{aligned}
$$

![光线方向 d 与平面法线 N，射线在平面上命中一点](/images/game101/13-ray-tracing/p28-plane.png)
*分母量的是每走一个参数单位，沿法线方向能靠近平面多少。 [第 13 讲 · p.28](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf#page=28)*

分母为零时，光线平行于平面或整条光线都在平面内，没有唯一的交点。分母很小时，交点对数值误差也会很敏感。

#### 三角形与 Möller–Trumbore 算法

上面的算例先求平面交点，再判断点是否在三角形里。也可以直接联立方程求 $t,u,v$。

$$
\begin{aligned}
\mathbf o+t\mathbf d
&= A+u(B-A)\\
&\quad+v(C-A)
\end{aligned}
$$

[Möller–Trumbore 算法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf#page=29)由这个方程直接求出 $t,u,v$。检查 $u\ge0,\ v\ge0,\ u+v\le1$ 和 $t$ 的有效范围，就能判断是否命中三角形。命中后，重心坐标 $(1-u-v,u,v)$ 还能用来插值法线和 UV。

令 $\mathbf e_1=B-A,\mathbf e_2=C-A$，再记 $\mathbf s=\mathbf o-A$。把式子移项，未知数就排成了一个三元线性系统。

$$
-t\mathbf d+u\mathbf e_1+v\mathbf e_2=\mathbf s
$$

要单独留下 $u$，找一根同时垂直于 $\mathbf d$ 和 $\mathbf e_2$ 的向量做点积就行。取 $\mathbf p=\mathbf d\times\mathbf e_2$，第一和第三项同时消失。

再令 $\mathbf q=\mathbf s\times\mathbf e_1$，利用标量三重积循环换位不变，可以把[另外两个系数](https://www.scratchapixel.com/lessons/3d-basic-rendering/ray-tracing-rendering-a-triangle/moller-trumbore-ray-triangle-intersection.html)也写成相同分母的形式。

$$
\begin{aligned}
D&=\mathbf e_1\cdot\mathbf p\\
u&=(\mathbf s\cdot\mathbf p)/D\\
v&=(\mathbf d\cdot\mathbf q)/D\\
t&=(\mathbf e_2\cdot\mathbf q)/D
\end{aligned}
$$

$D$ 等于射线方向与未归一化面法线点积的相反数。三角形退化或射线平行于平面时，不能用它做除法。双面都要检测时，负的 $D$ 本身也可以给出有效交点。

代入开头的三角形，有 $\mathbf p=(2,0,-1/4)$、$\mathbf q=(0,12,-6)$、$D=9$。三个分子依次为 $1.5,4.5,24$，所以 $u=1/6,v=1/2,t=8/3$。这次连三角形所在的平面方程都不用单独存下来。

#### 阴影光线的有效区间

查阴影也要做射线求交，只是这次得给 $t$ 规定上限。若起点为 $P$，点光源在 $L$，方向取 $L-P$，走到灯时 $t=1$。若先把方向归一化，上限就变成了 $\|L-P\|$。改变方向向量的长度时，上限也得跟着换算，否则可能漏掉遮挡物，或把灯后面的物体算进去。

#### 射线法判断内外

对于封闭、没有自交的网格，从待测点向足够远的外部发一条射线。每真正穿过一次表面，内外状态就翻转一次。终点在外部，穿过奇数次说明起点在里面，偶数次说明起点在外面。

如果刚好打到两个三角形的共享边，同一次穿越可能被记两次。擦过一个顶点也未必改变内外状态。实现时应统一处理边界，或换一个避开退化情况的方向。网格本身如果没封口，就未必有明确的内部。

### 轴对齐包围盒的相交区间

以[课件里的圣米格尔场景](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf#page=32)为例，场景有约 1070 万个三角形。一张 $1920\times1080$ 的图，即便每像素只发一条主光线，逐个试也要做约 $2.22\times10^{13}$ 次三角形求交。光线最终往往只留下一个命中，绝大部分时间都花在证明其他三角形没有挡住它。

用轴对齐包围盒（AABB）包住一批三角形。光线没碰到盒子，整批三角形都可以跳过。碰到盒子，还得继续测里面的三角形。

![分别求射线落在横向和纵向区间里的参数范围，再取两个区间的交集](/images/game101/13-ray-tracing/p37-slabs.png)
*左右两条边界限制 x，上下两条限制 y。只有两段红线重叠时，光线才真的在盒内。 [第 13 讲 · p.37](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf#page=37)*

例如光线在 $t\in[1,5]$ 时满足 $x$ 的限制，在 $[3,7]$ 时满足 $y$ 的限制，在 $[2,4]$ 时满足 $z$ 的限制。等到 $t=3$ 才三项同时满足，走过 $t=4$ 就已经有一项不满足了。

$$
\begin{aligned}
t_{\rm enter}&=\max(t_x^-,t_y^-,t_z^-)\\
t_{\rm exit}&=\min(t_x^+,t_y^+,t_z^+)
\end{aligned}
$$

其中 $t_x^-,t_x^+$ 是光线与两侧平面相交参数中较小和较大的那个。若 $d_x<0$，先碰到的反而是 $x$ 较大的平面。若 $d_x=0$，看原点是否落在这两平面之间即可。落在外面便不相交，落在里面则这一轴不限制 $t$。

还要把得到的区间与射线本身的有效区间取交集。对从 $t=0$ 开始的射线，检查 $t_{\rm exit}\ge\max(t_{\rm enter},0)$。从盒内出发时，进入时间可以是负数。**相等的情形也要保留。** 像墙面这样完全平行于坐标平面的三角形，包围盒沿某一轴的厚度可能恰好为零。

为什么特意选[和坐标轴对齐的盒子](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf#page=40)？把平面法线换成 $(1,0,0)$，原来两个三维点积的商，立刻简化成 $t=(x_0-o_x)/d_x$。一条光线反复测试不同的盒子时，还可以复用方向分量的倒数。盒子可以包得稍微松一点，多做几次精确求交。要是包得太紧漏掉了模型的一角，后面的求交再准确也补不回来。

## 第 14 讲 · 光线追踪（加速结构）

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf)

### 均匀网格

[上一讲](#轴对齐包围盒的相交区间)给整组物体套了一个包围盒。光线要是没打中盒子，一次就能跳过所有物体。麻烦在于相机对着场景时，主光线大多都会进入盒子。

把包围盒划成大小相同的格子，每格记录与它相交的图元。沿射线依次走过各格，只测试这些格子里的图元。

![一条射线按顺序穿过蓝色网格，在其中一个格子里命中圆](/images/game101/14-acceleration/p9-uniform.png)
*遇到含物体的格子只说明要检查那个物体。红点才是真正的交点。 [第 14 讲 · p.9](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=9)*

#### 网格遍历

以边长为 1 的二维方格为例。射线从 $(0.2,0.3)$ 出发，方向为 $(1,0.5)$。到下一条竖线 $x=1$ 需要 $t=0.8$，到下一条横线 $y=1$ 要 $t=1.4$。先过竖线，进入右边一格。

下一条横线还是 $y=1$，原来算出的 1.4 可以接着用。竖线变为 $x=2$，相交参数加 1，得到 1.8。这回先过横线。再下一条横线的参数就是 $1.4+1/0.5=3.4$。每一步只需比较各方向下一次越界的参数，更新其中最小的一个。

推广到三维，沿第 $i$ 轴每跨一格，参数增加 $\Delta t_i=h_i/|d_i|$，其中 $h_i$ 是格子的宽度。射线平行于某组格面时，忽略那一轴。这样不用和每个小盒子的六个面从头求交。

遍历顺序是从近到远，为什么还不能找到第一个交点就停？假如当前格子占 $t\in[2,3]$，格子里有个很大的三角形，求交得到 $t=8$。它和当前格子有重叠，交点却还在后面好几格。只有最近交点的 $t$ 不大于下一次越界的参数，才可以停下来。

#### 网格分辨率

格子太大，每格仍有大量三角形。格子太小，光线要穿过很多空格子，同一物体也可能被记录许多次。[课上的「体育场里放茶壶」](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=14)恰好把这两种代价放在一起。为表现茶壶上的细节，整个体育场都得按茶壶的尺度切格子。

[课件的经验值](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=12)是三维格子**总数**约等于物体数的 27 倍。例如立方体场景里均匀分布着 1000 个物体，可以先试 $30^3=27000$ 格。体育场里的茶壶就不适合这个估计。更合理的做法是只在茶壶附近继续细分。

### 空间划分与物体划分

![相同的一组圆分别用规则递归划分、轴对齐二分和任意方向的直线切开](/images/game101/14-acceleration/p16-kd.png)
*左图每次把二维区域分成四份，中间每次选一个轴切一刀，右边的切线可以倾斜。 [第 14 讲 · p.16](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=16)*

- **四叉树和八叉树**。每次把一个区域均分为四块，三维时分成八块。
- **KD 树**。每次垂直于一根坐标轴切分成两个区域。$k$ 指空间的维数，三维时可选 $x,y,z$ 三个轴。
- **BSP 树**。二叉空间划分允许切分平面取任意朝向。

如果一片三角形跨过切分平面，左右两边可能都要存它的引用。换个思路，把三角形分成几组，再给每组算包围盒，就得到了**层次包围盒**（Bounding Volume Hierarchy，BVH）。

![四组不同颜色的三角形分别装进包围盒，右边的二叉树记录层次](/images/game101/14-acceleration/p33-bvh.png)
*看左边的红、蓝两组。盒子允许重叠，三角形本身仍然各归一组。 [第 14 讲 · p.33](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=33)*

| 比较项 | KD 树 | BVH |
| --- | --- | --- |
| 划分对象 | 当前空间区域 | 当前图元集合 |
| 两个子区域 | 内部不重叠 | 包围盒允许重叠 |
| 跨界的大三角形 | 可能在两个子树里出现 | 通常只分给一个子树 |
| 遍历依据 | 射线和切分平面的关系 | 射线与子包围盒的相交区间 |

#### KD 树的遍历

[内部节点](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=20)记录切分轴、切分位置和两个孩子，物体列表放在叶子里。假设射线进入当前节点的区间为 $[2,9]$，此处按 $x=5$ 分成左右两半，射线的 $x(t)=1+t$。解得 $t_{\rm split}=4$，于是先用区间 $[2,4]$ 查左半，再用 $[4,9]$ 查右半。

若在左半找到 $t=3$ 的有效命中，不用再查右半。若切分时刻落在 $[2,9]$ 之外，这一段就在同一侧，只需要沿一个孩子向下。方向换成 $d_x<0$，先经过的又变成右半。左右指的是空间位置，远近要等射线来了才能定。

#### BVH 的构建与遍历

课上的构建方法是选包围盒最长的一轴，按三角形重心在该轴上的坐标排序，从中间分成两组。对子组重复，直到叶子里只剩很少的图元。按中位数分能让两边数量相近，却未必让盒子之间的重叠最小。

[构建 BVH](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=34)时，内部节点存自己的包围盒和两个孩子，叶子才存图元列表。叶子里可以保留几个图元。直接测这几个三角形，有时比再测两个子盒子还快。

[遍历](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=37)时先求射线和当前盒子的相交区间。区间为空就返回未命中，到了叶子才逐个精确求交，否则递归合并子节点的结果。分组时只比较重心，计算包围盒时却得把**完整三角形**包进去。

假设一条射线进入左、右盒子的参数分别为 2 和 4。先去左边找到一个交点，$t=7$。右边仍然可能有一个 $t=5$ 的交点，不能直接返回。若左边找到的是 $t=3$，就可以跳过右边了，射线走到 4 才有机会碰到它。

所以找最近交点时，可以用当前最小的 $t$ 不断缩短待查区间。对通向点光源的阴影射线，只关心这段路上有没有不透明遮挡，找到任意一个有效遮挡就能停。

#### 表面积启发式（SAH）

用中位数划分，树很平衡，查询也不一定快。比如两组很长的三角形，重心分在左右两侧，盒子却几乎叠在一起。射线每次都得走左右两支，极端情况下仍然会测遍所有三角形。[PBRT 的构建示例](https://pbr-book.org/4ed/Primitives_and_Intersection_Acceleration/Bounding_Volume_Hierarchies)会估计继续划分的开销。

设一个节点有 8 个三角形，均分给两个子节点。测一个三角形的代价记为 1，测两个子盒子的总开销也暂取 1。光线已经打中父盒子，继续打中左右子盒子的条件概率分别是 $p_L,p_R$。忽略提前退出，平均代价为

$$
C=1+4p_L+4p_R
$$

如果两个概率都是 0.3，平均只花 3.4。若两个盒子几乎重合，概率都到了 0.95，开销就成了 8.6，直接测完 8 个三角形还更快。两边概率之和可以大于 1，一条射线能同时穿过两个盒子。**表面积启发式**（SAH）在均匀的随机直线模型下，用子盒与父盒的表面积之比来估计这两个条件概率。

### 辐射通量、立体角与辐射强度

灯泡和手电筒可以发出相同的总辐射功率，手电筒却能把正前方的白纸照得更亮。区别在于这些功率分到了多大的方向范围里。

![光从一点向四周发出、落到一块表面、沿一束细窄方向传播](/images/game101/14-acceleration/p45-measures.png)
*第一幅固定光源看方向，第二幅固定受光面看总量，第三幅还要分清光从哪里来。 [第 14 讲 · p.45](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=45)*

**辐射通量** $\Phi=\mathrm dQ/\mathrm dt$，即单位时间通过的辐射能，$1\,\mathrm W=1\,\mathrm J/\mathrm s$。

[传感器示意图](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=44)里，曝光期间陆续有光子到达。若每颗光子的能量相同，单位时间通过的光子数翻倍，通量就翻倍。若光的频率不同，还得按单颗光子的能量 $h\nu$ 换算。数目相同的蓝光和红光光子，带来的能量并不相同。

**立体角** $\Omega=A/r^2$。从球心发出的同一个圆锥在半径为 $r$ 的球面上截出面积 $A$。半径加倍，面积变成四倍，比值不变。单位为球面度（sr），整个球占 $4\pi$，半球占 $2\pi$。

![球面上一小块区域沿经线和纬线的两条边长不同](/images/game101/14-acceleration/p49-solidangle.png)
*越靠近极点，纬线圈越小。相同的方位角变化对应的实际弧长也越短。 [第 14 讲 · p.49](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=49)*

这里的极角 $\theta$ 从北极往下量，方位角 $\phi$ 绕着竖轴转。极角方向的边长是 $r\,\mathrm d\theta$，沿纬线的边长是 $r\sin\theta\,\mathrm d\phi$。相乘再除以 $r^2$，得到

$$
\mathrm d\omega=\sin\theta\,\mathrm d\theta\,\mathrm d\phi
$$

课上用 $\omega$ 表示球面上的一个方向，用 $\mathrm d\omega$ 表示这个方向附近的一小片立体角。

**辐射强度** $I=\mathrm d\Phi/\mathrm d\omega$，即单位立体角内的辐射通量。各向均匀的点光源有 $I=\Phi/(4\pi)$。接收面移远时，光源朝这个方向发出的强度没变，同一块接收面截获的功率变小了。

#### 圆锥的立体角

沿着光束中心取极轴，半顶角为 $\alpha$ 的圆锥包含全部方位角，极角只到 $\alpha$。把这些小块加起来，

$$
\begin{aligned}
\Omega
&=\int_0^{2\pi}\int_0^\alpha
  \sin\theta\,\mathrm d\theta\,\mathrm d\phi\\
&=2\pi(1-\cos\alpha)
\end{aligned}
$$

代入 $\alpha=\pi/2$ 和 $\pi$，正好回到半球和整球。对发光不均匀的灯，已知各方向的强度，就把每个 $I(\omega)\,\mathrm d\omega$ 加起来，得到总辐射通量。

假设光源总辐射通量为 $4\pi\,\mathrm W$。朝整个球面均匀发光，每球面度分到 $1\,\mathrm W$。

若把相同功率全都均匀限制在半顶角为 $60^\circ$ 的圆锥内，这个圆锥占 $2\pi(1-\cos60^\circ)=\pi$ 球面度，锥内强度就变成 $4\,\mathrm{W/sr}$。灯的总功率没变，正前方的白纸却能接到四倍的光。

#### 辐射通量与光通量

[课件里的灯泡标了 11 W 和 815 lm](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=53)。11 W 是输入电功率。辐射通量也用瓦表示，但输入的电功率只有一部分变成了可见光。人眼对不同波长的敏感程度不同，按视觉响应加权后得到光通量，单位为流明（lm）。

假设这 815 lm 均匀分布在整球上，平均发光强度为 $815/(4\pi)\approx64.9$ 坎德拉。$\mathrm{cd}=\mathrm{lm/sr}$ 与前面 $\mathrm{W/sr}$ 的几何关系一样，分子的含义不同。知道流明数还不能唯一反推出辐射功率，得再知道灯的光谱。

## 第 15 讲 · 辐射度量学、渲染方程与全局光照

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_15.pdf)

### 辐照度与辐亮度

[第 7 讲](#漫反射与入射角)算点光源的漫反射要除以 $r^2$。可追踪一条光线找到发光表面后，为什么又可以直接取它的辐亮度？

拿相机正对一块均匀发光的屏幕，焦距和曝光不变，退到两倍远。屏幕在照片里的宽高各减半，覆盖的像素数只剩约四分之一。只要中心像素的视野仍完全落在屏幕内部，它的读数却几乎没变。

| 物理量 | 定义 | 单位 |
| --- | --- | --- |
| 辐射通量 $\Phi$（flux） | 每秒传递多少能量 | $\mathrm W$ |
| 辐射强度 $I$（intensity） | 光源向单位立体角发出多少功率 | $\mathrm{W/sr}$ |
| 辐照度 $E$（irradiance） | 单位表面积收到多少功率 | $\mathrm{W/m^2}$ |
| 辐亮度 $L$（radiance） | 沿某方向，每单位投影面积、每单位立体角传递多少功率 | $\mathrm{W/(m^2\,sr)}$ |

#### 点光源的距离衰减

一小块面积 $\mathrm dA$ 距点光源 $r$，法线与指向灯的方向夹角为 $\theta$。从灯看，这块面的投影面积是 $\cos\theta\,\mathrm dA$，占据的立体角为投影面积除以 $r^2$。正面受光且没有遮挡时，

$$
\begin{aligned}
\mathrm d\Phi&=I\,\mathrm d\omega\\
&=I\frac{\cos\theta\,\mathrm dA}{r^2}\\
E&=\frac{\mathrm d\Phi}{\mathrm dA}
=\frac{I\cos\theta}{r^2}
\end{aligned}
$$

这里与距离平方成反比的是**接收面上的辐照度**。

上一讲的手电筒有 $4\,\mathrm{W/sr}$ 的辐射强度。白纸正对灯放在 1 米处，收到 $4\,\mathrm{W/m^2}$。移到 2 米处，只剩 $1\,\mathrm{W/m^2}$。再把纸的法线转过 $60^\circ$，投影面积减半，辐照度也再减半。

[课件用四季解释余弦定律](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_15.pdf#page=11)。同一束近似平行的阳光，正午太阳高度越低，铺到地面上的面积就越大。忽略大气的影响，太阳高度角为 $30^\circ$ 时，光线与地面法线夹角为 $60^\circ$，单位水平面积收到的功率只有直射时的一半。地轴倾斜还会影响白昼长短，计算一整天收到的能量时要再对时间积分。

#### 从入射辐亮度到辐照度

假设两盏灯分别放在桌子的左、右两边，每次只开一盏，调到桌面中心那一小块区域收到的功率相等。对一张白纸，两次看起来可能差不多。换成镜子，在同一位置看，一次可能正好看见灯，另一次却一片暗。

![表面上一点的单位半球，某一小束入射方向在表面法线方向有余弦投影](/images/game101/15-radiometry/p19-radiance.png)
*辐亮度还区分图中的每一个方向，辐照度把整个上半球的贡献加在了一起。 [第 15 讲 · p.19](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_15.pdf#page=19)*

记 $\omega_i$ 为从表面点 $p$ **指向来光处**的单位方向，$\theta_i$ 为它与法线的夹角。沿着这个方向看，面积 $\mathrm dA$ 投影到垂直于光束的平面上，只剩 $\cos\theta_i\,\mathrm dA$。把这小束入射光的功率除以投影面积，再除以它占据的立体角，就得到入射辐亮度。

$$
L_i=\frac{\mathrm d^2\Phi}{\cos\theta_i\,\mathrm dA\,\mathrm d\omega_i}
$$

反过来，每个方向上的 $L_i$ 乘回余弦和立体角，得到这一束光对单位表面积的贡献。对整个上半球 $\Omega^+$ 积分便是总辐照度。

$$
\begin{aligned}
\mathrm dE_i&=L_i(p,\omega_i)\cos\theta_i\,\mathrm d\omega_i\\
E(p)&=\int_{\Omega^+}L_i(p,\omega_i)\cos\theta_i\,\mathrm d\omega_i
\end{aligned}
$$

所以两盏灯可以给出一样的 $E$，对应的 $L_i$ 分布却不同。一旦对方向积分完，单凭 $E$ 就没办法知道灯在镜子的哪一边了。

#### 辐亮度沿光线保持不变

在均匀、无吸收、无散射也不发光的介质里，考虑两小块互相可见的表面 $A,B$，相距 $r$。

从 A 看 B，B 占据的立体角为 $\mathrm d\omega_B=\cos\theta_B\,\mathrm dA_B/r^2$。从 B 看 A 则交换下标。两个角各自从所在表面的法线量起。

先在 A 端算这束光。按[出射辐亮度的定义](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_15.pdf#page=18)，朝 B 发出的功率为

$$
\begin{aligned}
\mathrm d^2\Phi
&=L_o(A)\cos\theta_A\,\mathrm dA_A\,\mathrm d\omega_B\\
&=L_o(A)G\,\mathrm dA_A\,\mathrm dA_B\\
G&=\frac{\cos\theta_A\cos\theta_B}{r^2}
\end{aligned}
$$

再在 B 端按[入射辐亮度的定义](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_15.pdf#page=17)算一遍，得到的功率是 $L_i(B)G\,\mathrm dA_A\,\mathrm dA_B$。两块小面之间的光没有损失，两式相等，消去相同的投影和距离因子，正好得到 $L_i(B)=L_o(A)$。方向参数在这里省略了，两端说的都是连接这两点的同一束光。

现在再看发光的屏幕。相机退远，屏幕占的立体角变小，整块传感器收到的功率随之减小。沿着那条仍然指向屏幕中心的光线，$L$ 却没变。对立体角积分时已经考虑了距离，再把辐亮度除以 $r^2$，距离就算了两次。

### 双向反射分布函数（BRDF）

要区分白纸和镜子，可以只开一个方向上的灯，测量从另一个方向观察时表面亮了多少。入射方向 $\omega_i$ 上增加一小份辐照度 $\mathrm dE_i$，出射方向 $\omega_o$ 上反射的辐亮度增加 $\mathrm dL_o$，两者之比就是 BRDF。

$$
f_r(p,\omega_i,\omega_o)
=\frac{\mathrm dL_o(p,\omega_o)}{\mathrm dE_i(p,\omega_i)}
$$

![光从右上方到达表面，一部分反射到左上方，两条线都与法线形成夹角](/images/game101/15-radiometry/p22-brdf.png)
*右侧箭头画的是光的传播方向。公式里用的入射方向从表面指向光源，恰好和这支箭头相反。 [第 15 讲 · p.22](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_15.pdf#page=22)*

BRDF 的单位是 $\mathrm{sr}^{-1}$。它表示单位入射辐照度在一个出射方向上的响应。某个方向的数值可以大于 1，判断是否守恒，要把所有出射方向的能量加起来。

#### 反射方程与能量守恒

算[反射方程](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_15.pdf#page=29)时，固定相机位置，即固定出射方向 $\omega_o$。灯光和周围物体从各个方向照过来，要对**入射方向**积分。

$$
L_r(\omega_o)=\int_{\Omega^+}
f_r(\omega_i,\omega_o)\,\mathrm dE_i
$$

检查材质是否守恒时，固定来自 $\omega_i$ 的一束光，统计表面一共反射了多少。对**出射方向**积分，被动反射表面应满足

$$
\int_{\Omega^+} f_r(\omega_i,\omega_o)
\cos\theta_o\,\mathrm d\omega_o\le 1
$$

高光峰值很大，分布却可以很窄。只要乘上投影因子后积分不超过 1，就没有凭空多出能量。

#### 理想漫反射的归一化

理想漫反射向各个方向的出射辐亮度相同。设 BRDF 是常数 $c$，反照率 $\rho$ 表示入射功率中被反射出去的比例。计算反射总功率时，每个方向上的投影面积不同，要乘 $\cos\theta_o$。

$$
\begin{aligned}
\rho
&=c\int_{\Omega^+}\cos\theta_o\,\mathrm d\omega_o\\
&=2\pi c\int_0^{\pi/2}
\cos\theta\sin\theta\,\mathrm d\theta\\
&=2\pi c\cdot\tfrac12=c\pi
\end{aligned}
$$

绕法线转一圈给出 $2\pi$，从法线扫到切平面又给出 $1/2$。于是 $f_r=\rho/\pi$，$L_o=\rho E/\pi$。这里的 $\pi$ 来自余弦加权后的立体角。若所有入射方向上的辐亮度都是 $L$，就有 $E=\pi L$，表面反射的辐亮度恰好为 $\rho L$。

这也把[第 7 讲](#漫反射与入射角)的经验公式和这里的物理量对上了。若 $I$ 是辐射强度，$k_d$ 填的是反照率 $\rho$，严格的漫反射辐亮度要写成 $(\rho/\pi)\,I\cos\theta/r^2$。课件前面把常数吸收在系数里。复用同一张颜色贴图时，先看公式里的系数究竟代表反照率还是 BRDF。

### 渲染方程与递归光传输

把每个方向的 $\mathrm dE_i$ 换成 $L_i\cos\theta_i\,\mathrm d\omega_i$，在反射方程前再加上表面自发光项 $L_e$，就得到渲染方程。这里省略了固定的表面位置 $p$ 和出射方向 $\omega_o$。

$$
L_o=L_e+\int_{\Omega^+} f_r\,L_i\cos\theta_i\,\mathrm d\omega_i
$$

写到这里才发现，右边的 $L_i$ 也要求解。比如从白墙的墙脚 $p$ 沿某个方向 $\omega_i$ 看过去，第一个交点 $q$ 落在了红地毯上。中间没有参与介质时，地毯沿反方向送出的光就是墙脚收到的光。

$$
L_i(p,\omega_i)=L_o(q,-\omega_i)
$$

现在要计算地毯上 $q$ 点的出射光，又得在那儿写一遍同样的方程。遮挡也在这里起作用。若墙和地毯之间插了一块木板，找到的第一个交点就换了。若射线什么也没碰到，就去查环境光。

![只有直接照明的庭院，拱廊下方的墙壁和天花板几乎全黑](/images/game101/15-radiometry/p37-direct.png)
*只算直射光。注意右边标出的 p 点。 [第 15 讲 · p.37](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_15.pdf#page=37)*
![累计多次反射后的同一个庭院，拱廊里能看清墙上的画](/images/game101/15-radiometry/p42-global.png)
*允许光在场景里多走几段，拱廊里也能收到光。 [第 15 讲 · p.42](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_15.pdf#page=42)*

#### 直接光照和间接光照

太阳直射的石柱在第一张图里就已经很亮，拱廊内侧看不到太阳，却能看到外面受光的石板。只调曝光，原来为零的地方仍然是零，柱子却会先过曝。

把一次反射和传播写成算子 $K$，就能把上面的递归展开。这里用 $L_e$ 表示发射项，避免和辐照度 $E$ 混淆。

$$
\begin{aligned}
L&=L_e+KL\\
&=L_e+KL_e+K^2L_e+\cdots
\end{aligned}
$$

用几条具体路径对照展开式，$K$ 的幂次就是光从灯到相机之前发生的反射次数。

| 项 | 对应的光路 |
| --- | --- |
| $L_e$ | 灯 → 眼睛 |
| $KL_e$ | 灯 → 墙 → 眼睛 |
| $K^2L_e$ | 灯 → 地毯 → 墙 → 眼睛 |

把地毯换成蓝色，第二条光路没变，第三条光路送到墙上的光却变了。只算直接光照时，给第二条路径加再多样本也算不出墙脚的颜色变化。

#### 两个漫反射面的相互照明

[课件把光传输写成了线性方程](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_15.pdf#page=33)。想象只有墙和地毯两块均匀漫反射表面，先把灯直接照亮它们之后，朝外反射的亮度分别取为 1 和 2。假设地毯的亮度每增加 1，墙就额外亮 0.2，反过来墙对地毯的系数是 0.5。用 $W,C$ 表示最终亮度，

$$
W=1+0.2C,\qquad C=2+0.5W
$$

只算直射得到 $(1,2)$，把对方上一轮的结果代回去，依次得到 $(1.4,2.5)$、$(1.5,2.7)$、$(1.54,2.75)$。直接联立求解则得到 $W=14/9,C=25/9$。一束光在这里来回一次，贡献只剩 $0.2\times0.5=0.1$，逐轮累加会越来越接近这个解。

这个小例子把直接照明作为已知项。若把光源也放回场景，已知项就是 $L_e$。移项得到 $(I-K)L=L_e$，$I$ 是恒等算子。

把 $I+K+\cdots+K^m$ 乘上 $I-K$，中间项一一抵消，只剩 $I-K^{m+1}$。当高阶项的贡献趋于零时，就得到[按反射次数展开的解](https://pbr-book.org/4ed/Light_Transport_I_Surface_Reflection/The_Light_Transport_Equation)。真实场景里，位置和方向都是连续的，直接列出所有未知数再解方程就很难了。

### 期望与概率密度

掷一颗均匀骰子，六个点数各以 $1/6$ 的概率出现。[期望](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_15.pdf#page=46)是 $\sum_x xp(x)=3.5$，尽管没有哪一次会掷出 3.5。若点数决定光路的贡献，记贡献为 $g(x)$，就要算 $\sum_x g(x)p(x)$。比如 $g(x)=x^2$，结果是 $91/6$，与把平均点数平方得到的 $12.25$ 不同。

[把离散点数换成连续方向](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_15.pdf#page=48)，概率密度 $p(\omega)$ 非负，在整个采样域上的积分为 1。一小片方向被选到的概率近似为 $p(\omega)\,\mathrm d\omega$，而抽到的方向所对应的平均贡献为

$$
\mathbb E[g(\omega)]
=\int g(\omega)p(\omega)\,\mathrm d\omega
$$

如果把渲染方程的被积函数记作 $f(\omega)$，采样以后直接平均 $f$，得到的期望是 $\int f(\omega)p(\omega)\,\mathrm d\omega$。和想求的积分相比，多了一个 $p$。这就是下一讲蒙特卡洛积分里要除以采样密度的原因。

## 第 16 讲 · 蒙特卡洛积分与路径追踪

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_16.pdf)

### 蒙特卡洛积分

[上一讲](#渲染方程与递归光传输)的渲染方程要把整个半球上各个方向的贡献加起来。先算一个只有两个方向的情形。

两盏灯的贡献分别是 2 和 8。每次随机选一盏算光照，如果直接把多次结果平均，最终会接近 5，可我们要求的是 $2+8=10$。等概率抽样时，抽中哪盏灯都要把它的贡献除以 $1/2$ 才对。

| 选灯概率 | 抽到第一盏 | 抽到第二盏 | 期望 |
| --- | ---: | ---: | ---: |
| $0.5, 0.5$ | $2/0.5=4$ | $8/0.5=16$ | 10 |
| $0.2, 0.8$ | $2/0.2=10$ | $8/0.8=10$ | 10 |

两种抽法的期望相同，第二种连抽哪盏灯都不影响结果。

连续情形把求和换成积分，把概率换成概率密度。令 $X$ 服从密度 $p$，在 $f$ 非零的区域要有采样机会。根据期望的定义，

$$
\begin{aligned}
\mathbb E\left[\frac{f(X)}{p(X)}\right]
&=\int \frac{f(x)}{p(x)}p(x)\,\mathrm dx\\
&=\int f(x)\,\mathrm dx
\end{aligned}
$$

在 $[a,b]$ 上均匀采样时，密度为 $1/(b-a)$，除以密度就等于乘区间长度。这正是用底乘平均高度来估计曲线下的面积。

例如只看 $[0,0.2]$。均匀分布的密度为 5，大于 1。落在前 $0.01$ 这段里的概率是 $5\times0.01=0.05$。后面在小面积光源上采样，算到很大的概率密度时，也可以这样检查。

#### 重要性采样和方差

第二种抽法有个问题。得先知道两盏灯的贡献是 2 和 8，才能选出这样的概率，真知道了也就不用采样了。实际能用的是贡献的大致分布，比如灯在哪个方向、材质倾向往哪边反射。让采样密度尽量接近被积函数的大小，就是重要性采样。

把 $N$ 次[独立抽样的估计](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_16.pdf#page=12)写全，$\widehat I_N$ 本身也是一个随机变量。令 $Y_i=f(X_i)/p(X_i)$，

$$
\begin{aligned}
\widehat I_N&=\frac1N\sum_{i=1}^N Y_i\\
\mathbb E[\widehat I_N]&=I\\
\operatorname{Var}[\widehat I_N]&=\frac{\operatorname{Var}[Y_1]}{N}
\end{aligned}
$$

最后一行用到了独立同分布和有限方差。求和时方差相加，求平均时方差再除以 $N^2$。等概率选灯，4 和 16 离期望都差 6，单次方差是 36。平均 36 次，标准差才降到 1。按贡献比例选灯，单次方差就已经是 0。

还有一个极端情况。若把第二盏灯的采样概率直接改成零，第一次就只能得到 2，以后也永远只能得到 2。画面很稳定，结果却错了。要求被积函数非零的地方有采样机会，就是为了防止某部分光照从估计里彻底消失。

### 半球采样

省去自发光项，把反射方程里的被积函数写成 $f_rL_i\cos\theta$。从上半球按立体角密度 $p_\omega$ 选一个方向，沿它发出一条射线。这个样本给出的估计为

$$
\widehat L_r=
\frac{f_r L_i\cos\theta}{p_\omega(\omega)}
$$

半球均匀采样时 $p_\omega=1/(2\pi)$。这里的「均匀」指相同立体角被选中的概率相同。直接把极角和方位角都取成均匀随机数，会把太多样本挤到极点附近。

拿法线周围 $60^\circ$ 的圆锥检验。$60^\circ$ 占极角范围的三分之二，但用[第 14 讲](#辐射通量立体角与辐射强度)的 $\sin\theta$ 加权，它只占半球立体角的 $1-\cos60^\circ=1/2$。均匀抽极角会有三分之二的样本落在这里，均匀抽方向只应该有一半。

因此可以让 $z=\cos\theta$ 在 $[0,1]$ 上均匀，方位角 $\phi$ 在 $[0,2\pi)$ 上均匀，二者独立。因为 $\lvert\mathrm dz\rvert=\sin\theta\,\mathrm d\theta$，刚好补上球面面积随纬度的变化。

在高度 $z$ 处，单位球的截面半径为 $r=\sqrt{1-z^2}$，所以方向向量为

$$
\omega=(r\cos\phi,\ r\sin\phi,\ z).
$$

这里把局部法线当成 $+z$ 轴。统计 $z>1/2$ 的比例，应接近刚才算出的 $1/2$。

#### 余弦加权采样

想象一块反照率为 $\rho$ 的白板，整个上半球的入射辐亮度都是 $L$。根据[上一讲](#理想漫反射的归一化)，正确答案是 $\rho L$。

均匀采样时，单个样本给出 $2\rho L\cos\theta$。从法线附近取样几乎得到两倍的答案，贴近地平线取样又几乎是零。如果改用 $p_\omega=\cos\theta/\pi$，

$$
\frac{(\rho/\pi)L\cos\theta}{\cos\theta/\pi}
=\rho L
$$

这个特例每一次都能算对。实际场景里的 $L_i$ 随方向和遮挡变化，仍会有噪声。不过我们已经消除了由余弦项本身带来的那部分波动。

还可以从密度反推随机数该怎么用。对余弦加权分布，先把方位角积分掉。用 $z=\cos\theta$ 代替极角以后，高度的概率密度是 $p_z(z)=2z$，从 0 到 $z$ 的累积概率为 $z^2$。所以给两个独立的 $[0,1)$ 均匀随机数 $\xi_1,\xi_2$，可以取

$$
z=\sqrt{\xi_1},\qquad\phi=2\pi\xi_2
$$

再沿用刚才的坐标公式。现在 $z>1/2$ 的概率是 $1-(1/2)^2=3/4$，靠近法线的方向被选得更多了。若真的这样取了方向，分母却仍填 $1/(2\pi)$，就会把这些方向的贡献算得过大。

### 路径追踪

Whitted 式追踪遇到镜面，沿反射方向找就够了。墙上的漫反射却可能来自整个半球。要算出墙脚的红色，至少得有机会从墙面追到地毯。

在墙上随机选一个方向，沿它找到地毯上的点，用这个点的出射辐亮度代替刚才公式里的 $L_i$。地毯上的出射辐亮度又是一个半球积分。递归时，每一层还要重新抽很多个方向吗？

![每个表面交点向许多方向发射光线，下一次反射继续分叉](/images/game101/16-path-tracing/p27-branching.png)
*每次分出 100 条，三次就有一百万条。 [第 16 讲 · p.27](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_16.pdf#page=27)*
![多条穿过同一像素的独立路径在物体表面选择不同的反射方向](/images/game101/16-path-tracing/p29-paths.png)
*每条路径只选一个方向继续走，重复生成许多条路径。 [第 16 讲 · p.29](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_16.pdf#page=29)*

按[课上第一版递归](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_16.pdf#page=26)，墙面抽 100 个方向，每个交点又抽 100 个方向，如果都能继续反射，第三层就需要 $100^3$ 条射线。

[路径追踪](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_16.pdf#page=28)把多次采样放在像素上。每个交点只选一个方向继续走，同一像素发出 100 条路径，各走 3 步，只需 300 次延续，另算主光线和阴影光线。这样一条路径的开销随长度线性增长。一次在墙上选到的方向只能看到地毯，下一条路径却可以去看天花板。

每走一步，路径权重多乘一个 $f_r\cos\theta/p_\omega$。到达灯时，用沿途累积的权重乘上灯的辐亮度，再对许多条路径取平均。

拿刚才的余弦采样验算。经过理想漫反射表面时，权重每次恰好乘上反照率 $\rho$。一条路径从相机出发，经反照率为 0.8 的墙、0.5 的地毯，最后碰到辐亮度为 10 的灯。在这个颜色通道上，它贡献 $0.8\times0.5\times10=4$。这只是一条路径的样本值，还有许多路径根本碰不到灯。

#### 每像素样本数（SPP）

独立同分布、方差有限时，平均值的标准差随 $1/\sqrt N$ 下降。想让噪声的典型幅度减半，样本数就得从 16 加到 64。

如果主光线每次都穿过像素中心，增加 SPP 只会减小光路采样的噪声。要减轻物体边缘的锯齿，还得改变像素内的采样位置。

#### 俄罗斯轮盘赌与无偏终止

只算三次反射，相当于把渲染方程展开式后面的正贡献全部删掉。即使每个像素再采一百万次，少掉的光也回不来。这里需要区分**噪声**和**偏差**。

俄罗斯轮盘赌（Russian roulette）让路径以概率 $q$ 继续，继续时把尚未计算的后续贡献乘 $1/q$，否则这部分返回零。假设后续原本能贡献 4，取 $q=0.8$，平均就有

$$
0.8\times 5+0.2\times0=4
$$

已经算出的直接光不必一起赌掉。假设前面已经算到 3，后面还有刚才的 4。存活时返回 $3+5=8$，终止时也要返回 3，期望才是 7。单条路径的波动变大了，平均路径长度却可以缩短。

若从当前交点开始每次都以 $q=0.8$ 继续，至少再走一步的概率是 0.8，至少再走两步的概率是 $0.8^2$。把这些概率加起来，平均还能走 $q/(1-q)=4$ 步。没有规定最长只能走 4 步，少数路径仍能走到很深处。若把 $q$ 设得过小，存活下来的样本要乘很大的补偿系数，图里就容易出现零星的亮点。

### 直接光源采样

假设一盏灯只占半球立体角的千分之一，其他方向全黑。均匀抽 100 个独立方向，一次都没碰到灯的概率仍有 $0.999^{100}\approx90.5\%$。这样的估计可以无偏，单看一张图却很可能到处都是黑点。

![同样的半球采样方式下，面光源越小，能打中它的随机方向越少](/images/game101/16-path-tracing/p38-smalllight.png)
*把灯缩小，半球上的大多数方向都会错过它。 [第 16 讲 · p.38](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_16.pdf#page=38)*

解决[小光源难采到的问题](https://pangruitao.com/post/2659)，可以直接在灯面上选一个点 $y$，从着色点 $x$ 连过去，再发一条阴影射线检查中间是否有遮挡。这一步常叫**直接光采样**或 next event estimation。

#### 面积密度和立体角密度

渲染方程对立体角积分，灯面上采样得到的却是面积密度。直接把后者填进分母，连单位都对不上。

![灯面微元在着色点的单位球上投影，距离和发光面倾角共同决定立体角](/images/game101/16-path-tracing/p40-jacobian.png)
*把面积投影到垂直于连线的平面上，再除以距离平方。图中的 θ′ 在灯那一端。 [第 16 讲 · p.40](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_16.pdf#page=40)*

记两点距离为 $r$。在接收点 $x$，用法线和指向灯的方向量出 $\theta_x$。在灯上选中的点 $y$，用灯的法线和指回 $x$ 的方向量出 $\theta_y$。以下只考虑两端余弦都为正的情形。对单面反射、单面发光的模型，只要其中一端背对另一端，贡献就为零。灯上小块面积 $\mathrm dA_y$ 对应的立体角为

$$
\mathrm d\omega_x=\frac{\cos\theta_y}{r^2}\,\mathrm dA_y
$$

同一次采样，落在这块面积上的概率和落在对应方向范围内的概率应当相等。所以 $p_A\,\mathrm dA_y=p_\omega\,\mathrm d\omega_x$，换算后是

$$
p_\omega=p_A\frac{r^2}{\cos\theta_y}
$$

把它代入本讲开头的单样本估计，再用 $V(x,y)$ 表示两点是否互相可见，就得到

$$
\begin{aligned}
\widehat L_{\rm dir}&=
\frac{L_e(y\to x)\,f_r\,V(x,y)}{p_A(y)}\\
&\quad\cdot\frac{\cos\theta_x\cos\theta_y}{r^2}
\end{aligned}
$$

两个余弦来自不同地方。一个决定接收面能截住多少光，另一个决定灯在接收点看来有多大。若均匀采样面积为 $A$ 的一盏灯，$p_A=1/A$。如果先以概率 $p_j$ 挑中第 $j$ 盏灯，再在灯面上均匀选点，分母就要用联合密度 $p_j/A_j$。漏掉选灯这一步，场景中多加一盏灯，渲染出来的平均亮度就可能不对。

拿一盏面积为 $2\,\mathrm{m}^2$ 的灯算一次。某次选到的点离桌面 2 米，$\cos\theta_y=1/2$，$\cos\theta_x=1$。面积密度为 $1/2$，对应的立体角密度为 $(1/2)\times4/(1/2)=4$。

若灯的辐亮度为 8，表面是反照率为 0.5 的漫反射材质，而且连线没有被挡住，两种算法分别给出

$$
\begin{aligned}
\widehat L_{\omega}
&=8\cdot\frac{0.5}{\pi}\cdot\frac{1}{4}\\
\widehat L_A
&=8\cdot\frac{0.5}{\pi}\cdot\frac{0.5}{4}\cdot2
\end{aligned}
$$

两个结果都是 $1/\pi$。这里是同一个灯面样本换了两种写法，只该记一次贡献。

#### 直接光的重复计算

从相机经过桌面再到灯，既可以在桌面直接采样灯上的点，也可以随机选一个反射方向恰好打中灯。若把两种估计的完整贡献直接相加，同一条光路就会计算两次。[课件的简化算法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_16.pdf#page=43)在普通反射表面单独估计直接光，让随机延续的分支负责间接光。相机直接看到光源时，仍须保留光源的自发光。

沿着[最后一版流程](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_16.pdf#page=43)走一条具体路径。相机先看见墙，在墙上选一个灯面点，发阴影射线，通过可见性测试就得到「灯到墙到眼睛」。接着做轮盘赌，若路径存活，按材质或半球分布抽一个方向，打到地毯。在地毯上再次连灯，得到「灯到地毯到墙到眼睛」。后一项回到墙面时，要乘墙面的反射权重，也要除以刚才的存活概率。

#### 路径权重的更新

从相机出发时记路径权重 $\beta=1$。每到一个交点，先用**到达这里时的权重**乘当地算出的直接光，累加到像素里。选好下一段方向且通过轮盘赌以后，再更新

$$
\beta_{\rm next}
=\beta\,\frac{f_r\cos\theta}{p_\omega q}
$$

假设墙面反照率为 0.6，按余弦加权采样，存活概率为 0.8。反射项除以方向密度后只剩 0.6，到达地毯时 $\beta=0.6/0.8=0.75$。

若墙上算出的直接光为 1，地毯上为 2，存活时记 $1+0.75\times2=2.5$，终止时记 1。只对是否存活求平均，得到

$$
0.8\times2.5+0.2\times1=2.2=1+0.6\times2
$$

地毯上的 2 已经算过地毯的反射，回到墙面时只需要再乘墙的反射权重。

理想镜子是个例外。整盏灯上随机挑一点，几乎不可能恰好挑到镜面反射方向上。所以沿镜面方向继续追时，即使直接撞到灯也得保留它的贡献。[实际的路径追踪器](https://pbr-book.org/4ed/Light_Transport_I_Surface_Reflection/A_Better_Path_Tracer)会单独处理这种只能沿确定方向采样的事件。若两种策略都能采到同一类光路，还可以用多重重要性采样分配权重。

#### 线性空间里的样本平均

先把每条路径的亮度截到 1 再平均会怎样？两个样本分别为 0 和 2，平均值本来是 1，截断以后只剩 0.5。应该先在线性空间里累加光照，再考虑曝光和显示编码。

对照[康奈尔盒子的照片和渲染结果](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_16.pdf#page=46)，箱子下面的阴影、侧墙对附近表面的染色、灯板本身，分别对应可见性、间接反射和自发光。增加样本只能减少估计这些量时的噪声。

## 第 17 讲 · 材质与外观

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf)

### 漫反射、光泽反射和理想镜面

同一盏长条灯照在白纸、磨砂金属和镜子上。白纸上只能看到一片亮区，磨砂金属上有一条模糊的亮带，镜子里能看清灯管。移动相机，后两者的亮斑还会跟着动。

- 理想漫反射把各个方向来的光按余弦加权汇总，出射辐亮度不随观察方向改变。
- 有光泽的表面（glossy）把许多能量集中到镜面方向附近，离这个方向越远，通常贡献越小。
- 理想镜面只把一个特定入射方向的光反到眼睛里。此时在整个半球上连续地随机挑方向，恰好挑中它的概率为零。需要直接算出那个方向。

描述同一点的表面反射，只需给定 BRDF。若光线能穿过界面，或从一处皮肤进入、从附近另一处出来，还要描述透射和内部散射。

#### 理想镜面与 δ 分布

如果把磨砂金属的反射峰越收越窄，总能量不变，峰值就会越来越高。极限情况下只剩一个方向。给这个方向一个很大的有限值能表示镜子吗？单个方向占的立体角为零，乘上再大的有限值，积分仍然是零。

所以[理想镜面](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=15)在连续积分里要用狄拉克 δ 分布来描述。它的作用是从积分里取出镜面方向的那一项。实际追踪时直接算出唯一的反射方向，查询那里送来的光，再乘反射率。这里也能看出上一讲的两种采样为什么要分开处理。连续分布用单位立体角上的密度，选反射还是折射这样的离散事件用概率。

### 镜面反射与折射

沿用[第 7 讲](#漫反射与入射角)的方向约定，$\omega_i$ 从表面指向来光处。把它分解为沿法线和切平面的两个分量。镜面反射保留法向分量、反转切向分量，所以

$$
\omega_o=2(\mathbf n\cdot\omega_i)\mathbf n-\omega_i
$$

若用沿传播方向指向表面的射线方向 $\mathbf d=-\omega_i$，反射方向就写成 $\mathbf d-2(\mathbf d\cdot\mathbf n)\mathbf n$。正入射时，代入 $\mathbf d=-\mathbf n$，反射方向恰好是 $+\mathbf n$。

折射方向由斯涅尔定律决定，入射角和折射角都从界面法线量起。

$$
\eta_i\sin\theta_i=\eta_t\sin\theta_t
$$

#### 全反射与斯涅尔窗

以光从水中射入空气为例，折射率分别为 1.33 和 1。

- 入射角为 $30^\circ$ 时，$\sin\theta_t=1.33\sin30^\circ=0.665$，折射角约为 $41.7^\circ$，折射光偏离法线。
- 入射角增大到 $\arcsin(1/1.33)\approx48.8^\circ$ 时，折射光贴着水面，这就是临界角。
- 再增加到 $60^\circ$，按公式要求 $\sin\theta_t>1$，已经没有实数解，发生全反射。从空气射进水里时折射率之比小于 1，不会遇到这个限制。

![潜水员在水下看到圆形的水面窗口以及窗口外的全反射区域](/images/game101/17-materials/p19-snell.png)
*岸上的整个半球被折进一个圆形窗口里。窗口外看到的是水下景物的反射。 [第 17 讲 · p.19](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=19)*

可以用光路可逆来理解这张图。岸上的人从正上方走向地平线，入射角从 $0^\circ$ 变到接近 $90^\circ$，在水下看来却只从 $0^\circ$ 走到了临界角。所以[斯涅尔窗](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=19)的完整张角就是两倍临界角，约 $97.5^\circ$。

[实现折射](https://pbr-book.org/4ed/Reflection_Models/Specular_Reflection_and_Transmission)时不必真的求两个角。设 $c_i=\cos\theta_i$，$\eta=\eta_i/\eta_t$，用斯涅尔定律得到

$$
\cos^2\theta_t=1-\eta^2(1-c_i^2)
$$

先检查右边。小于零就只有反射分支，非负时才开方求折射角的余弦。光线从玻璃内部打到另一侧表面时，入射介质已经变成玻璃，不能沿用第一次进入玻璃时的折射率之比。

### 菲涅尔反射率

斯涅尔定律只决定光往哪儿走。菲涅尔方程决定不同角度下有多少能量被反射。对空气和无吸收玻璃的平整界面，正入射时反射率为

$$
F_0=\left(\frac{\eta_i-\eta_t}{\eta_i+\eta_t}\right)^2
$$

取 $1$ 和 $1.5$，结果是 $0.04$。垂直看过去，一个界面反射约 4% 的入射功率。视线逐渐贴近表面，反射率会趋近于 1。这就是为什么隔着玻璃正看能看清窗外，斜着看却容易看见自己。

![相机位置逐渐降低，桌面上纸盒的倒影越来越明显](/images/game101/17-materials/p20-fresnel.png)
*对照纸盒底边下方。即使桌面材质不变，掠射角下的反射也会增强。 [第 17 讲 · p.20](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=20)*

精确的[菲涅尔公式](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=23)把电场沿垂直和平行于入射面的两个方向分开，分别算功率反射率 $R_s,R_p$。对非偏振入射光，取 $F=(R_s+R_p)/2$。只想近似描述空气射向玻璃时的角度变化，可以用 Schlick 近似。

$$
F(\theta)\approx F_0+(1-F_0)(1-\cos\theta)^5
$$

取 $F_0=0.04$，入射角 $60^\circ$ 时约为 $0.04+0.96/32=0.07$，到 $80^\circ$ 就约为 0.41。曲线在正面较平，接近擦边时才迅速升高。对从高折射率介质射向低折射率介质的光，要先判断全反射，不能指望这条近似自动给出临界角。

#### 布儒斯特角与偏振

![空气射向玻璃的菲涅尔曲线，绿色的 p 分量在入射角约 56 度降到零，蓝色的 s 分量还在增大](/images/game101/17-materials/p21-glass.png)
*空气到玻璃。红线在正入射处从 4% 开始。 [第 17 讲 · p.21](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=21)*
![导体的菲涅尔曲线，两种偏振的反射率都较高，红色平均曲线在接近掠射时先降后升](/images/game101/17-materials/p22-conductor.png)
*课件选的这块导体在正入射时就反射了约 92% 的光。 [第 17 讲 · p.22](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=22)*

玻璃图中降到零的绿线对应 $R_p$。当反射光和折射光互相垂直时，$\theta_i+\theta_t=90^\circ$。代回斯涅尔定律，得到 $\tan\theta_i=\eta_t/\eta_i$。空气射向这块玻璃时，角度约为 $56.3^\circ$，叫作**布儒斯特角**。

此刻 $p$ 偏振的光完全透过界面，$s$ 偏振仍有一部分反射。红线取两者平均，自然不会降到零。

再沿横轴走到 $60^\circ$。按[完整的菲涅尔方程](https://www.pbr-book.org/4ed/Reflection_Models/Specular_Reflection_and_Transmission)算，$R_s\approx0.177$，$R_p\approx0.002$，平均约为 0.089。前面用 Schlick 算出的 0.07 接近红线，无法单独解释蓝线和绿线。

导体图里的绿线始终离零很远，红线也有一小段随角度增大而下降。进入导体的光会被强烈吸收，反射率又随波长变化。金和铜连高光都带有自己的颜色。

### 微表面模型

假设把磨砂金属放大，看到的是许多朝向不同的小镜面。整块板有一条宏观法线 $\mathbf n$，单个小镜面有自己的法线 $\mathbf m$。给定入射方向和观察方向，究竟哪些小镜面能把灯反到眼睛里？

沿用前面的镜面反射公式，把法线换成 $\mathbf m$，移项得到 $\omega_i+\omega_o=2(\mathbf m\cdot\omega_i)\mathbf m$。因此符合条件的恰好是法线指向半程向量 $\mathbf h$ 的那些小镜面。

$$
\mathbf h=\frac{\omega_i+\omega_o}{\|\omega_i+\omega_o\|}
$$

这样再回头看[第 7 讲](#半程向量与镜面高光)，Blinn–Phong 里用来算高光的半程向量有了具体的几何含义。$\mathbf n$ 越接近 $\mathbf h$，对法线集中在 $\mathbf n$ 附近的材质来说，能把光送到眼睛里的小镜面往往就越多。

![两种不同宽度的微表面法线分布、微观起伏和对应球体高光](/images/game101/17-materials/p27-facets.png)
*上面的小镜面朝向集中，亮斑也集中。下面的朝向分散，高光被摊到了更大的角度范围。 [第 17 讲 · p.27](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=27)*

对同一侧入射和出射的镜面反射分量，微表面 BRDF 常写成

$$
f_r=
\frac{D(\mathbf h)\,F(\omega_i,\mathbf h)\,G(\omega_i,\omega_o)}
{4(\mathbf n\cdot\omega_i)(\mathbf n\cdot\omega_o)}
$$

- $D$ 描述微表面法线的分布，粗糙度主要通过它影响高光的形状。
- $F$ 是单个微表面在这个入射角下的菲涅尔反射率。
- $G$ 处理周围微表面对入射光的遮挡和对出射光的遮蔽。

#### 法线分布的归一化

看一片微小镜面，它倾斜时在大平面上投下的面积要乘 $\mathbf n\cdot\mathbf m$，其中 $\mathbf m$ 是小镜面的单位法线。因此[法线分布函数](https://pbr-book.org/4ed/Reflection_Models/Roughness_Using_Microfacet_Theory)按投影面积归一化。

$$
\int_{\Omega^+}D(\mathbf m)
(\mathbf n\cdot\mathbf m)\,\mathrm d\omega_m=1
$$

粗糙度增大，高光变宽，中心通常也暗了。这两件事其实相关。朝向被摊到更大的范围，原来集中在宏观法线附近的那一部分就少了。尤其在掠射角下，单个小镜面反射变强，邻近的凸起却也更容易挡住光。最终亮度还要看 $F$ 和 $G$。

### BRDF 的性质

![拉丝金属锅底出现随纹理方向延展的辐射状亮带](/images/game101/17-materials/p33-brushed.png)
*锅底留下的加工纹路给表面引入了方向。只知道宏观法线，还不足以确定亮带朝哪边伸展。 [第 17 讲 · p.33](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=33)*

**各向同性**看的是旋转。把光源和观察方向一起绕法线旋转，响应不变，两个方位角就只需保留差值。拉丝金属、绸缎等还得看相对于纹路的方向，属于各向异性。

**互易性**看的是交换。普通互易反射材质满足 $f_r(\omega_i,\omega_o)=f_r(\omega_o,\omega_i)$。有方向性的拉丝金属仍可以满足互易性。交换方向后，照度、距离和投影面积可能变了，拍出的像素值未必相同。

**能量守恒**要求固定入射方向，把反射分布在所有出射方向上积分，得到的总反射率不超过 1。

$$
\int_{\Omega^+} f_r(\omega_i,\omega_o)
\cos\theta_o\,\mathrm d\omega_o\le 1
$$

还有[非负性和线性](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=37)。普通被动表面不会从一个方向反射出负的能量。固定材质和几何，把两盏灯分别打开测得的反射辐亮度相加，应当等于同时打开的结果。相机若已经自动调了曝光、做过色调映射，照片上的数值就不一定还能直接相加。

### BRDF 的测量

天鹅绒和普通棉布可以有相近的正面颜色，但改变照明和观察方向，高光的宽度和位置就会不同。测 BRDF 要把这些角度也记录下来。

![测角反射仪把样品放在中心，让光源和探测器从不同角度对准样品](/images/game101/17-materials/p43-measure.png)
*一次测量对应一对方向。镜面高光越窄，越需要在峰值附近密集采样。 [第 17 讲 · p.43](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=43)*

测量 BRDF 时，入射方向和出射方向各有两个角度，共四个自由度。各向同性让两个方位角可以合成一个相对角，互易性让交换方向后的测量可以复用。高光很窄时，若峰值恰好落在两个采样方向之间，插值就会低估亮度。

用测角反射仪固定一块材料，调整小光源和传感器的位置。每次先标定表面实际收到的辐照度，再量出它向传感器方向反射的辐亮度，两者之比就是该方向组合下的 BRDF。只把相机拍到的颜色填进表里，还会把入射角和灯的强度混进材质。

[基于图像的办法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=42)把均匀材质做成已知形状的球。球上每一点的法线不同，拍一张照片就同时观测到许多局部入射和出射方向。这里要求表面各处有相同的反射规律。若一半涂金属、一半涂橡胶，就不能再把两边的像素当成同一个 BRDF 的不同角度。

#### 角度采样与存储

按[课件的表格尺寸](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=47)，$90\times90\times180$ 已经有 145.8 万个条目。若每项存三个 32 位浮点数，一种材质就需要约 16.7 MiB。均匀加密三个角度，每个方向多一倍采样，总存储量就变成八倍。

高光附近、入射几乎擦过表面的位置，以及光偏向原路返回的逆反射方向，反射率常变化得很快。可以换用和半程向量相关的角度，把采样集中到高光附近。实际使用还得考虑，任意给一对方向能否快速插值出结果，以及能否从测得的分布中抽出适合路径追踪的方向。

## 第 18 讲 · 高级光线传播与复杂外观建模

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf)

### 焦散与镜面光路

太阳光经过起伏的水面折射，在池底某些地方聚集，形成焦散（caustics）。从池底选一个点直接连到太阳，连线穿过水面时并没有按折射定律转弯。[第 16 讲](#直接光源采样)那条直线阴影射线解决不了这个问题。

![光穿过透明物体或在曲面上反射后，在桌面聚成明亮的焦散图案](/images/game101/18-light-transport/p11-caustic.png)
*亮纹只占桌面的一小块，却集中了很多条光路的贡献。 [第 18 讲 · p.11](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=11)*

换个方向想，从太阳出发，光线遇到水面时自然按折射定律转弯，很容易落在那些亮纹上。光路可以反过来走，从两端找到同一类光路的难度却可能差很多。

#### 双向路径追踪（BDPT）

从相机和光源各走一段，再尝试连接两边的顶点。比如灯罩只留一个小口，从房间里随机往回找，很难正好穿过它。从灯出发，却有机会先找到被照亮的那一小块天花板，再把它和相机一侧的路径连起来。

![相同采样数下，带灯罩的台灯场景用普通路径追踪和双向路径追踪得到的结果](/images/game101/18-light-transport/p7-bdpt.png)
*看台灯上方和墙角。这个场景中，从灯端出发更容易找到穿过灯罩开口的路径。 [第 18 讲 · p.7](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=7)*

同一条完整路径可能从不同位置断开、再由不同策略连成。连接前要检查可见性和材质能否把两个方向接起来，合并结果时还要分配权重。理想镜面的出射方向被严格限制，两端随便挑点硬连，通常也接不上。

#### Metropolis 光线传输（MLT）

假设房间里有两扇狭窄的天窗。已经找到一条穿过第一扇窗的路径，给这条路径的采样值加一点[随机扰动](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=8)，很可能又能找到一条有效路径。但只做小扰动，样本可能一直留在第一扇窗附近。跨度较大的跳跃能让第二扇窗也有机会被发现。

如果只接受比当前更亮的路径，结果会偏亮。[MLT 的接受规则](https://graphics.stanford.edu/papers/metro/)允许转移到贡献较小的路径，并按目标分布处理权重。代价在于相邻样本相关，探索不充分时会出现成片的噪声。

### 光子映射（Photon Mapping）

回到泳池。沿太阳光的方向发射大量携带通量的样本，经过折射后，记录它们在池底的落点、方向和能量。相机光线打到池底时，查询交点附近有多少光子落下来。两边的路径不必正好落在同一点。

![表面散布许多光子落点，以着色点 x 为中心取一个邻域估计密度](/images/game101/18-light-transport/p13-photons.png)
*画一个更大的圆，能找到更多光子，也更容易把亮纹两侧的样本混在一起。 [第 18 讲 · p.13](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=13)*

假设每个光子的通量已经按发射总数归一化。取半径 $r$ 的圆盘，附近表面近似平坦，最简单的辐照度估计就是

$$
\widehat E(x)\approx
\frac{\sum_{j\in B_r(x)}\Delta\Phi_j}{\pi r^2}
$$

要得到朝眼睛的辐亮度，还要根据光子到达的方向乘相应的 BRDF。半径大，结果稳定，却把细节抹平了。半径很小，圆里可能一个光子都没有。

把半径从 2 mm 改成 1 mm。均匀区域里，预计落入圆盘的光子数变成原来的四分之一，圆盘面积也缩小到四分之一，估计的辐照度基本不变。若圆盘横跨明暗边界，半径缩小后能少混入一些暗处的样本，亮纹会变窄。代价是光子数变少，单次估计更不稳定。

[课件中的密度估计](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=13)也可以反过来做，先找最近的 $k$ 个光子，再把第 $k$ 个光子到查询点的距离作为半径。光子多的地方圈小一些，少的地方圈大一些。若桌板很薄，只按空间距离找邻居还可能收到背面的光子，造成漏光。

#### 无偏性和一致性

把查询半径固定，发射的光子再多，最后算出的也是圆盘里的平均值。亮纹边缘本来有一条清楚的分界，这个平均值却可能始终介于明暗之间。

- 无偏性要求给定样本数下估计量的期望等于真值。
- 一致性要求随着样本数增加，估计量依概率收敛到真值。

光子映射可以有偏但一致。关键是半径逐渐缩小，同时邻域里的有效样本数还要增加。例如局部密度近似均匀，半径减半，发射数增为 8 倍，圆盘面积只剩四分之一，预计仍能收到原来两倍的光子。

### 顶点连接与合并、即时辐射度

[顶点连接与合并（VCM）](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=16)把双向路径追踪和光子映射放在了一起。连接要在两点之间补一条满足几何和材质约束的边，合并则允许两边的路径在一个小邻域里相遇。两种方法可能估计到同一部分光照，[原论文](https://iliyan.com/publications/VertexMerging/VertexMerging_SigAsia2012.pdf)用多重重要性采样分配权重。

换个场景，灯只照到一小块白墙。相机看到的几十万个地板点都可能收到这块墙反射的光。[即时辐射度（Instant Radiosity）](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=17)从灯端追踪，在墙上留下若干**虚拟点光源**（VPL）。每个地板点都可以复用同一批光源，只需分别计算它们从这里看有多亮、有没有被挡住。

这也解释了[课件里的两个局限](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=18)。把镜子上的反射点当成向许多方向发光的小灯，会丢掉严格的反射方向限制。若虚拟点光源离接收点太近，距离平方反比又会放大它的贡献，画面上就可能出现异常亮斑。

### 参与介质与体积散射

[第 15 讲](#渲染方程与递归光传输)里 $L_i(p,\omega)=L_o(q,-\omega)$ 有个前提，光从 $q$ 传到 $p$ 时，沿途的辐亮度不变。雾天打开车灯，站在侧面也能看见一条光束。光在打到墙面以前，就已经有一部分被雾滴散进了眼睛。

![一束光在介质里分别发生吸收、发射、出散射和入散射](/images/game101/18-light-transport/p24-scattering.png)
*沿黑色箭头观察。吸收和出散射减少这个方向上的光，发射和入散射增加它。 [第 18 讲 · p.24](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=24)*

雾就是一种参与介质。消光系数 $\sigma_t=\sigma_a+\sigma_s$，其中 $\sigma_a$ 是吸收系数，$\sigma_s$ 是散射系数。两者都会让原方向的光变少，但只有散射还会把光送往别的方向。

均匀介质里的直达透射率为 $T(d)=e^{-\sigma_t d}$。例如一米雾让原光束剩下一半，两米就剩四分之一。最终看到的颜色还要加上沿途发出的光和散进视线的光。

表面路径追踪在交点选下一个方向，[体积路径追踪](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=26)还要决定在介质里走多远才发生下一次散射。到达散射点时，用相函数描述光偏向哪个方向。云层的亮边和雾中的光柱都与此有关。

[体积中的一次采样](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=26)可以和表面求交放在同一条射线上比较。假设前方 5 米有一堵墙，介质均匀。到距离 $s$ 还没有发生相互作用的概率是 $e^{-\sigma_t s}$，所以用均匀随机数 $\xi$ 可以生成距离

$$
s=-\frac{\ln(1-\xi)}{\sigma_t}
$$

若 $s\ge5$，先到达墙面。若 $s<5$，就在介质里先发生一次事件。按模拟真实碰撞的做法，这次事件以 $\sigma_s/\sigma_t$ 的概率为散射，否则被吸收。发生散射时用相函数决定新方向。介质内部没有表面法线，方向范围是整个球面，不会再额外乘一次表面投影余弦。

取 $\sigma_s=0.15\,\mathrm{m}^{-1}$、$\sigma_a=0.05\,\mathrm{m}^{-1}$，5 米内沿这条射线可能有三种结果。

| 先发生什么 | 概率 | 约占 |
| --- | --- | --- |
| 直接到墙 | $e^{-1}$ | 36.8% |
| 途中散射 | $(1-e^{-1})\times0.75$ | 47.4% |
| 途中吸收 | $(1-e^{-1})\times0.25$ | 15.8% |

同样厚的一层雾，如果把两个系数交换，直达墙面的概率完全不变，途中散射的概率却只剩原来的三分之一。只测背景变暗了多少，很难据此判断从侧面会看到多亮的光柱。

### 次表面散射与 BSSRDF

用手电筒贴着手指照，光能从旁边一圈皮肤透出来。[第 15 讲](#双向反射分布函数brdf)的 BRDF 只联系同一个点的入射和出射方向。要描述这种**次表面散射**，还要知道光从哪个位置进来、在哪个位置出去。

![同一张脸分别使用局部表面反射和次表面散射，鼻翼与唇周的明暗过渡不同](/images/game101/18-light-transport/p60-bssrdf.png)
*看鼻翼的暗部和唇边，光在皮肤内部走了一段，附近位置的受光也影响了这里的颜色。 [第 18 讲 · p.60](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=60)*

BSSRDF 同时依赖入射点、出射点和两端的方向。[课件里的双重积分](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=56)可以拆开看。固定出射点 $x_o$ 和方向 $\omega_o$，另一处 $x_i$ 收到一小束辐照度 $\mathrm dE_i$。记两端的位置和方向决定的响应为 $S$，那么来自这块面积的贡献为

$$
\mathrm d^2 L_o=S(x_i,\omega_i,x_o,\omega_o)
\,\mathrm dE_i\,\mathrm dA_i
$$

先在 $x_i$ 把入射半球的方向加起来，再遍历表面上可能的入射位置。若所有贡献都集中在 $x_i=x_o$，就回到了只考虑局部反射的情形。

对光在内部散射很多次、已经很难记住原方向的材料，可以近似成扩散问题。[偶极子近似](https://graphics.stanford.edu/papers/bssrdf/)在表面下用一个源近似入射光散开的位置，再放一个虚源近似边界对扩散的影响。由此可以估计离入射点越远，表面上还能冒出多少光。对于很薄的耳廓或尖角，半无限平面的假设就没那么合适。

### 毛发、颗粒与织物

#### 发丝中的光路

![单根发丝内部的 R、TT 和 TRT 光路，分别经历反射、穿透和内部反射](/images/game101/18-light-transport/p33-hair.png)
*同一根头发上，一部分光在表面反射，另一部分进入内部再出来。它们的颜色和亮带位置都可能不同。 [第 18 讲 · p.33](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=33)*

这里 $R$ 表示反射，$T$ 表示透射。按光线经过界面的顺序读图。

- $R$ 在外表面反射一次。
- $TT$ 先透入，再从另一侧透出。
- $TRT$ 透入后先在内部反射一次，最后才透出。

后两条路在发丝内部传播了一段距离，色素会选择性地吸收部分波长。同一根头发上几条亮带的颜色可以不同。

Kajiya–Kay 模型利用发丝切线描述细长的高光。[Marschner 模型](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=33)进一步区分图中的几类光路。动物毛发还可能有明显的髓质层，[双层圆柱模型](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=42)把内部散射也算进去。

对照[人发和动物毛的截面](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=39)，外侧毛鳞片改变反射朝向，皮质里的色素会吸收部分波长，髓质则会让一部分穿入的光散射开来。图里带下标 $s$ 的路径，就是把这类内部散射也计入了透射和内反射。

#### 颗粒和织物的表示

一捧沙的轮廓、透过缝隙的光和颗粒内部的反射各有贡献。显式存下全部颗粒会占用大量空间。[程序化颗粒模型](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=49)可以按空间位置和固定的生成规则确定附近有哪些颗粒，等光线走到那一带再求交。重要的是同一个位置被不同光线查询时要得到相同的几何，否则连遮挡都无法保持一致。

拍一件衬衫的全身照时，一层带有方向性反射的表面可能已经够用。拉近到能看到纱线之间的空隙，[布料](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=64)可以建成有密度的介质，或直接建模一根根纤维。选择表示方法时，先估计一个像素实际覆盖了多少结构。

[课件里的三种布料](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=64)从轮廓上看最容易分辨。法线贴图能改变高光，轮廓仍是一条平滑的线。[体积模型](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=66)能让轮廓变得松散，也能表现透光。要在逆光下看清哪根纤维从哪根纱线里伸出来，还得像[最后一种做法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=67)那样给纤维具体的形状。

### 像素覆盖范围内的法线分布

![大面积统计得到的光滑法线分布和小区域里带有多个尖峰的分布](/images/game101/18-light-transport/p76-glints.png)
*把一个像素覆盖的区域缩小，真正参与反射的微表面数量也会变少。 [第 18 讲 · p.76](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=76)*

大范围统计出的微表面法线分布很光滑，一个像素内却可能只有几片方向合适的小镜面。相机一动，它们忽明忽暗，金属漆就有了闪点。若只把法线平均成一个方向再算高光，可能把这些亮点全部抹掉。细节接近光的波长时，还要考虑[衍射等波动效应](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=92)。

把[像素覆盖的那片表面](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=82)记为 $\mathcal P$。只统计 $\mathcal P$ 内有多少法线接近当前半程向量 $\mathbf h$，得到局部法线分布 $\mathcal P$-NDF。换个像素位置，或者拉近镜头让像素覆盖范围变小，统计结果都会变。

![左边四张法线贴图对应右边四个局部法线分布，竖纹产生横向窄带，离散小面形成散点](/images/game101/18-light-transport/p84-footprints.png)
*按相同的行列位置对照左右两组图。竖直纹理主要在水平方向改变坡度，所以右上角的法线分布沿水平方向拉开。 [第 18 讲 · p.84](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=84)*

再看左下角那种分成很多小块的表面。换个角度，$\mathbf h$ 从分布里的一个亮点滑进空隙，反射就会突然变暗。这是[表面真实的闪烁细节](https://rgl.epfl.ch/publications/Yan2014Rendering)。若是蒙特卡洛噪声，固定相机和光源、增加样本后应该逐渐消退。两者都呈亮点，盲目把画面抹平会一起丢掉。

### 衍射与程序纹理

当沟槽间距接近可见光的波长时，来自相邻位置的光有不同的相位。换一个观察角度，光程差改变，不同波长加强或抵消的程度也会改变。光盘表面随视角变化的彩色条带，就很难只靠给每个小面选一个反射方向来解释。

另一类细节来自材料本身。可以用一个连续的噪声函数 $n(x,y,z)$ 改变颜色，也可以像[课件的阈值例子](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=100)那样，超过阈值就用一种材料，否则用另一种。同一份噪声场就能给出渐变的云纹或边界清楚的斑块。

木纹可以用定义在三维空间里的函数生成。切开木块，端面和侧面的纹理便来自同一组内部结构在不同截面上的取值。

## 第 19 讲 · 相机与透镜

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf)

### 针孔成像与视场角

一片裸露的传感器也能记录辐照度。问题在于每个感光单元都收到许多方向的光，同一个位置混在一起的可能既有墙又有窗。在前面放一块只开了小孔的挡板，画面暗了，每个位置却能对应一个方向，图像也就出现了。

针孔让物点、光心和像点共线。传感器放在孔后，得到倒像。[第 4 讲](#透视投影与相似三角形)为了方便作图，把虚拟成像面放在孔前，得到正立的像。

之前一直想弄清楚成像面到底在近平面上，还是在近平面前面。把画面沿这些射线移到另一个距离，同时按比例调整宽高，取景范围就不变。所以可以把虚拟成像面画在近平面上，至于离相机多近的物体会被裁掉，则由近裁剪距离决定。机身里不需要有一块与近平面对应的部件。

#### 焦距的单位

第 5 讲投影用像素做单位，镜头标的焦距却是毫米。两者之间只差一个像素间距。假设传感器高 24 mm，竖直方向有 4000 个像素，每格间距为 $24/4000=0.006$ mm。50 mm 的投影距离就相当于约 8333 个像素。

照片缩到一半高，以像素为单位的焦距也要减半，视场角不变。只裁出正中间的一半高度，像素间距没变，视场角却变窄了。两种操作最后得到的图片尺寸可以完全相同。

#### 焦距、传感器和视场角

在针孔模型里，把投影中心到成像面的距离记作 $f$，传感器高度记作 $h$。从中心向上下边缘各连一条线，得到

$$
\theta_y=2\arctan\frac{h}{2f}
$$

![左边是不同焦距的取景角，右边四张照片从整座建筑逐渐收紧到屋顶](/images/game101/19-cameras/p16-fov.png)
*比较教堂两座塔楼的相对位置和周围被裁去的部分。 [第 19 讲 · p.16](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=16)*

把高 24 mm 的传感器装在焦距 50 mm 的相机上，垂直视场角约为 $27^\circ$。传感器的高度减半，镜头不变，就只截取了原来画面中间的一段。若把焦距也减半，取景范围就恢复了。对实际镜头，这个公式近似对应对焦在远处的情况。

#### 人像的透视关系

固定机位换长焦，针孔模型中各点的投影相对主点按同一比例放大。裁出相同的画面范围，透视关系没有变。拍人像时却经常要求脸在画面中占比不变，换长焦以后就得后退。

比如鼻尖到相机 30 cm，耳朵到相机 40 cm。在这两个深度处各放一把等长且平行于像面的尺子，投影长度之比是 $40/30\approx1.33$。相机后退 100 cm，比例变成 $140/130\approx1.08$。鼻子看起来没那么突出，是因为拍摄位置变了。这个比值里，焦距早就约掉了。

### 曝光、光圈和快门

传感器在一段时间里累积光能。若照度近似不变，单位面积上的曝光量就是 $H=E\Delta t$。在焦距固定的简化模型下，光圈直径为 $D$，光圈值（f-number）为 $N=f/D$。入光面积正比于 $D^2$，因此

$$
H\propto\frac{\Delta t}{N^2}
$$

把光圈从 $f/4$ 收到 $f/5.6$，直径约缩到 $1/\sqrt2$，单位时间收到的光约减半。把曝光时间从 $1/250$ 秒延长到 $1/125$ 秒，曝光量就大致补回来了。

| 操作 | 入射光子数 | 对画面的影响 |
| --- | --- | --- |
| 开大光圈 | 增加 | 离焦的点通常更模糊 |
| 延长曝光时间 | 增加 | 运动的物体在画面上留下更长的轨迹 |
| 固定光圈和快门，提高数字相机的 ISO | 入射光子数不变 | 改变信号增益或输出映射，也可能更容易看出噪声 |

若车灯在画面上每秒移动 1000 个像素，前面两组光圈和快门得到的曝光量几乎相同，车灯留下的轨迹却从 4 个像素拉长到了 8 个。

[卷帘快门](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=30)还能让快速旋转的螺旋桨看起来是弯的。它逐行开始曝光，顶端和底端记录的是不同瞬间的叶片。即使每一行的曝光都短到足以冻住运动，拼到一起的叶片也可能是弯的。

#### 相对孔径

[课件里的三支镜头](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=52)中，前两支的入瞳直径差一倍，为什么都标 $f/2$？

| 焦距 | 入瞳直径 | 光圈值 |
| ---: | ---: | ---: |
| 100 mm | 50 mm | 2 |
| 200 mm | 100 mm | 2 |
| 400 mm | 100 mm | 4 |

拍一块足够远、亮度均匀的墙，先忽略透镜损耗。第二支镜头比第一支收集同一小块墙面发出的光多约四倍，这块墙在传感器上成的像也扩大到约四倍面积。分到单位面积上的光便差不多。第三支保持第二支的入瞳直径，像的面积又扩大到四倍，辐照度就只剩约四分之一。这是拍摄时习惯用焦距与入瞳直径的比值标光圈的原因。

#### 运动模糊和时间走样

一个感光单元上的辐照度会随物体运动改变。更一般地，[曝光量](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=20)是时间上的积分，

$$
H(x,y)=\int_{t_0}^{t_0+\Delta t} E(x,y,t)\,\mathrm dt
$$

一颗亮点匀速经过某处，只覆盖了这个像素四分之一的曝光时间。若忽略背景，这个像素积累的光就只有亮点始终停在这里时的四分之一。整条运动轨迹都可见，但光被摊到更多像素上了。渲染运动模糊时也可以在快门区间内选多个时刻，先更新相机和物体的位置，再追踪光线。

[高速摄影](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=33)要分清两个时间。快门开多久，决定单张图把多长的运动叠在一起。两帧之间隔多久，决定能不能分清运动的先后。一秒拍 24 张，每张只曝光 $1/2000$ 秒，单张的轮子很清晰，连起来仍可能像在倒转。这和第 6 讲的时间走样是同一个问题。

### 薄透镜成像

针孔进光太少。直接把孔开大，同一个物点来的光会打在传感器的不同位置。透镜能把经过孔径不同位置的光重新汇聚。麻烦在于，来自不同距离的物点，汇聚的位置也不同。

![物点发出的平行于主轴的光线经透镜折射后穿过焦点，与穿过光心的光线交于像点](/images/game101/19-cameras/p42-thinlens.png)
*画两条特殊光线就能找到像点。焦距是平行光的会聚距离，近处物体的像距通常更大。 [第 19 讲 · p.42](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=42)*

设物距为 $z_o$，像距为 $z_i$，焦距为 $f$。这里都用正距离。物体高度为 $h_o$，倒像高度的绝对值为 $h_i$。沿过光心的射线看，$h_i/h_o=z_i/z_o$。沿先平行主轴、后经过焦点的射线看，$h_i/h_o=(z_i-f)/f$。两式相等，整理得

$$
\frac1{z_o}+\frac1{z_i}=\frac1f
$$

让物距从无穷远减小到 $2f$，像距就从接近 $f$ 增大到 $2f$。物体越靠近，清晰的像反而离透镜越远。想让近处也拍清楚，传感器和透镜之间的距离就得跟着调。

用 50 mm 的薄透镜对焦。物体在 2 m 处时，$z_i=50\times2000/(2000-50)\approx51.28$ mm。物体挪到 1 m 处时，$z_i\approx52.63$ mm。物体挪近了一米，像面只往后移了约 1.35 mm。若传感器停在原位，光线还没会聚就撞上了它。

#### 薄透镜公式的牛顿形式

[高斯作图](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=43)里还有第三条线，先经过物方焦点，穿过透镜后平行于主轴。分别从两侧的焦点量起，把物距和像距各减掉一个 $f$，就得到[牛顿形式](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=46)的薄透镜公式。

$$
(z_o-f)(z_i-f)=f^2
$$

把括号乘开，消去两边的 $f^2$，再除以 $fz_oz_i$，就是上面从透镜中心量距离的写法。以刚才的 50 mm 镜头为例，物体离物方焦点还有 1950 mm，像离像方焦点却只有 $2500/1950\approx1.28$ mm。这 1.28 mm 正好就是刚才算出的像距 51.28 mm 减去焦距。

把物距继续推到焦距附近，整理成 $z_i=fz_o/(z_o-f)$ 就能看出分界。物体从远处靠近焦点时，像距趋向无穷大。恰在焦点，出射光互相平行。物体再往里走，公式给出负像距，光线在传感器这一侧不再会聚，要反向延长才看到虚像。后面算弥散圆时，仍然只考虑 $z_o>f$ 的实像情况。

### 弥散圆、景深与焦深

![光线先在像平面会聚，再在蓝色的传感器平面形成有直径的光斑](/images/game101/19-cameras/p49-coc.png)
*黑色竖线标出这束光应该会聚的位置。蓝线离它越远，截到的光锥越宽。 [第 19 讲 · p.49](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=49)*

假设传感器到透镜的距离为 $z_s$。用图中两个相似三角形，得到弥散圆（circle of confusion，CoC）的直径

$$
c=D\,\frac{|z_s-z_i|}{z_i}
$$

合焦时 $z_s=z_i$，理想几何模型里 $c=0$。偏离焦平面同样多，光圈直径减半，弥散圆也减半。给定一个能接受的模糊直径，满足条件的那段物距范围就是**景深**（Depth of Field，DOF）。

沿用上面的镜头，把光圈设成 $f/4$，直径就是 12.5 mm。对焦仍锁在 2 m，1 m 处的亮点在传感器上会铺开约 $12.5\times1.35/52.63\approx0.32$ mm。收至 $f/8$ 后约为 0.16 mm。亮点的理想像面没有移动，落到传感器上的光斑却变小了。

用一个特例验算。相机对焦在无穷远，传感器位于 $z_s=f$。物距 $2f$ 的点应该在 $z_i=2f$ 处成像，传感器恰好在光锥半途，截到的圆直径就是 $D/2$。

![前景人物合焦，开大光圈时背景建筑模糊，收小光圈时背景细节清晰](/images/game101/19-cameras/p59-focus.png)
*比较人物身后穹顶的窗框。收小光圈时，更多距离上的点看起来都足够清楚。 [第 19 讲 · p.59](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=59)*

#### 景深的近界和远界

固定焦距 $f$ 和光圈值 $N$，把镜头对焦在物距 $s$。传感器放在 $z_s=fs/(s-f)$，另一个物距为 $z$ 的点本应在 $z_i=fz/(z-f)$ 成像。把这两项和 $D=f/N$ 代入弥散圆公式，

$$
c(z)=\frac{f^2}{N(s-f)}\frac{|z-s|}{z}
$$

令可接受的最大直径为 $c_0$，再把常数合成 $k=Nc_0(s-f)/f^2$。问题就变成解 $|z-s|\le kz$。分别考虑物体在对焦平面前后两侧，得到[景深的近界和远界](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=61)。

$$
z_{\rm near}=\frac{s}{1+k},\qquad
z_{\rm far}=\frac{s}{1-k}
$$

远界的式子要求 $k<1$。若 $k\ge1$，连无穷远处的弥散圆都不超过阈值，远界就取无穷远。

仍取 50 mm 镜头，对焦 2 m。为了比较，暂时把 $c_0$ 定成 0.03 mm，代入公式前把 2 m 换成 2000 mm。

| 光圈 | 景深近界 | 景深远界 |
| --- | ---: | ---: |
| $f/4$ | 1.83 m | 2.21 m |
| $f/8$ | 1.68 m | 2.46 m |

景深的前后两段并不对称。改变允许的模糊直径，表里的两个边界也会跟着变。把照片放大到能看清单个像素时，原来在小图里算清晰的字迹就可能显得模糊了。

#### 景深和焦深的区别

景深说的是物体能前后移动多少。若物体不动，改问传感器能离开理想像面多远，得到的就是像方的焦深。用同一个弥散圆公式，允许的偏离为 $|z_s-z_i|\le c_0z_i/D$。

把上表的 $f/4$ 带回来。镜头对焦在 2 m，理想像距约 51.28 mm，光圈直径 12.5 mm。传感器在前后两个方向各能偏离约 $0.03\times51.28/12.5=0.123$ mm。[课件图](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=61)把两段范围画在透镜两边。物体在镜头前可以移动几十厘米，传感器在镜头后只需要错开零点几毫米，画面就会显得模糊。

### 光线追踪中的薄透镜相机

先从像素中心经过透镜中心，找到这条直线与选定的**物方对焦平面**的交点 $Q$。再在光圈内取不同的位置，从这些位置分别朝 $Q$ 发射射线，把得到的辐亮度加权平均。

![同一传感器位置经过透镜不同位置发出射线，在选定的物方平面交于同一点](/images/game101/19-cameras/p57-aperturerays.png)
*两条线在兔子所在的对焦平面相交。换到前后不同深度，它们就分开了。 [第 19 讲 · p.57](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=57)*

若 $Q$ 在一张正对相机的报纸上，且中间无遮挡，各条射线就会读到同一处字迹。把报纸挪近一点，射线还没来得及相交就碰到了纸，读到的可能既有黑色笔画，也有白色纸面。平均以后，字的边缘就糊了。

[采样圆形光圈](https://pbr-book.org/4ed/Cameras_and_Film/Projective_Camera_Models)和第 16 讲的半球采样很像。半径为 $R/2$ 的小圆只占整个孔径面积的四分之一，应该有四分之一的样本落在里面。若半径直接从 $[0,R]$ 均匀抽，落在里面的样本却会有一半。

取两个独立的均匀随机数 $\xi_1,\xi_2$，令 $r=R\sqrt{\xi_1}$、$\phi=2\pi\xi_2$。镜头在 $z=0$ 时，从 $A=(r\cos\phi,r\sin\phi,0)$ 出发，沿 $Q-A$ 的方向追踪。

这里平均多条射线是在模拟离焦的形状。若还要表现开大光圈后照片变亮，必须把孔径面积和曝光时间的变化一起算进去。

把光圈缩成一个点，所有射线都从透镜中心出发，便回到了针孔模型。

## 第 20 讲 · 光场、颜色与感知

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf)

### 全光函数与四维光场

上一讲模拟景深时，同一个像素要从光圈的不同位置发射光线，最后把颜色平均起来。如果先把这些光线分别记录下来，拍完以后再决定怎么平均，就有机会改变对焦距离。

把观察位置 $(x,y,z)$、观察方向 $(\theta,\phi)$、波长 $\lambda$ 和时间 $\tau$ 都写出来，就得到七维的**全光函数**（plenoptic function）。

$$
P(x,y,z,\theta,\phi,\lambda,\tau)
$$

先固定拍摄时间，按三个通道各自的响应曲线对光谱积分，得到 RGB。每个通道还剩位置三维、方向二维。还能省掉哪一维？

[第 15 讲](#辐照度与辐亮度)推过，在真空中，光线在两次交互之间的辐亮度不变。沿观察方向往前挪一点，只要没越过表面，查到的仍是同一条光线。省掉沿线的位置，剩下的四维就构成了这里说的光场。

#### 双平面参数化

![光场的双平面参数化，紫色直线连接两个平面上的点](/images/game101/20-light-fields-color/p23-twoplanes.png)
*固定左侧平面上的一个点，向右侧平面的不同位置连线。每条线对应同一台针孔相机的一个观察方向。 [第 20 讲 · p.23](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=23)*

在物体前方选两张平行平面，按约定的观察方向，记下光线先后穿过它们的位置 $(s,t)$、$(u,v)$。这条光线的颜色就记为 $L(s,t,u,v)$。两个交点确定一条直线，所以四个数就够了。这种参数化只覆盖依次穿过这两个平面的光线。

- 固定 $(s,t)$，让 $(u,v)$ 变化，相当于从同一个位置朝不同方向看，得到一张针孔图像。
- 改变 $(s,t)$，就有了一组从不同位置看到的图像。
- 固定 $(u,v)$，让 $(s,t)$ 变化，可以看到经过第二张平面上同一点的光随方向怎样变化。那个点未必在真实物体表面上。

![四维光场按两种切片方式排列，上方是一组视角图，下方是一组方向切片](/images/game101/20-light-fields-color/p24-lightfield.png)
*找到上排红框里的那幅小图，再和右边的放大图对应。每张二维图只占四维数据中的一片。 [第 20 讲 · p.24](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=24)*

#### 新视角合成

[课件里的相机阵列](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=25)把许多机位排在一个平面上。每台相机拍一张二维照片，知道相机的位置和方向，便知道每个像素记录了光场中的哪条射线。也可以反过来用。[给定一个没拍过的新视角](https://graphics.stanford.edu/papers/light/)，对每个像素构造一条射线，再求它和两张参数平面的交点。

例如两张平面放在 $z=0$ 和 $z=1$。新相机中心在 $(0,0,-1)$，某条射线沿 $(0.2,0.1,1)$ 方向走。它先后穿过 $(0.2,0.1,0)$ 和 $(0.4,0.2,1)$，于是应该查询 $L(0.2,0.1,0.4,0.2)$。相机挪到第一张平面以外，构成新照片的这些射线就可能来自很多张旧照片。

#### 用光场做三维重建

刚看到 $L(s,t,u,v)$ 时，我想到的是，既然一条射线只要查一次就有颜色，直接拿光场来表示三维场景不就行了？

如果只要求从另一个位置看到这个场景，而且恰好记录过所需的光线，确实可以。但实际只拍了有限个机位，四个坐标都落在采样点之间时，最简单的四维线性插值就要查 $2^4=16$ 个邻近样本。

假设近处有栏杆，远处有一棵树。相邻两条射线可能一条看到栏杆，另一条穿过缝隙看到了树。两种颜色平均一下，栏杆就像半透明的了。如果新视角露出了一小片所有照片里都被遮住的树叶，那连可以插值的样本都没有。

存储量也很直观。$100\times100$ 个机位，每个机位一张 $1000\times1000$ 的 RGB 图，每个通道只用一个字节，直接存就要 30 GB。所以合成新视角和恢复几何是两件事。颜色能查出来，不代表已经知道这条射线在哪里碰到表面。

### 视差、深度与重新对焦

光场直接存的是射线颜色。同一块表面在不同视角下移了多少，里面其实还有深度信息。

只看水平方向。把两张平面的距离设为 1，第一张平面上的相机中心横坐标为 $s$。在相机前方深度 $Z$ 处选一个点，横坐标为 $X$。它的连线在第二张平面上经过 $u$。从相机正前方开始量，像点的横坐标就是 $a=u-s$。

假设所有相机的光轴平行，只沿水平方向移动。由相似三角形可得

$$
\begin{aligned}
a&=\frac{X-s}{Z}\\
\Delta a&=-\frac{\Delta s}{Z}
\end{aligned}
$$

把一根手指竖在书页前，左右眼轮流看。对齐书上的字，手指就左右跳。上式能算出它们各自挪了多远。相机向右移动 1 个单位，深度为 2 的手指在像面上向左移 0.5，深度为 10 的书页只移 0.1。

把各张照片的同一行按相机位置叠起来，固定点会留下斜线。以 $s$ 为横轴、$a$ 为纵轴，斜率就是 $-1/Z$。这类切片叫极平面图像（EPI）。前提是能认出同一个点。白墙上没有明显的纹理，杯子上的高光会随视角移动，想靠颜色找到同一个点就很难。遇到遮挡边界，一个点甚至只在部分照片中出现，斜线也会在这里断开。

#### 微透镜阵列与重新对焦

普通像素把不同入射方向的贡献加在一起。光场相机在传感器前放置微透镜阵列，让一小组感光单元分工记录不同方向的光。取每组中相同相对位置的样本，可以得到一个子孔径视图。换一个位置，就像把眼睛在主镜头的光圈里轻轻挪动。

![入射光经过微透镜阵列后落在传感器上不同的感光单元](/images/game101/20-light-fields-color/p35-microlens.png)
*左边照片里，每一个小圆盘都对应一枚微透镜。沿右图红、蓝两组光线看，同一枚微透镜下的感光单元记录了不同的方向。 [第 20 讲 · p.35](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=35)*

接着用手指和书页的例子。把第二张图向右移 0.1，字就对齐了，手指还差 $0.5-0.1=0.4$。这时把多个视角平均，字很清楚，手指边缘却散开了。若改为向右移 0.5，清楚的就换成了手指。整个过程只需要选定想对焦的深度，没用到每个像素的深度图。

把这次对齐写成公式。记第 $s$ 个机位拍到的那一行为 $I_s(a)$。想对焦到 $Z_0$，参考相机在 $s=0$，要合成它在位置 $a$ 的颜色，就到每张原图的 $a-s/Z_0$ 处去读。

$$
I_{\rm focus}(a)=\frac1M
\sum_{j=1}^{M} I_{s_j}(a-s_j/Z_0)
$$

把第二张图向右挪，等价于查原图时向左找，所以这里是减号。选大一些的机位范围，相当于让[合成孔径](https://graphics.stanford.edu/papers/lfcamera/)变大。对焦平面外的同一点在各图之间偏移更多，合成后就更模糊。只取中心机位，则回到单张针孔图像。

微透镜阵列也解释了光场相机的一个限制。传感器总采样数固定，若每 $10\times10$ 个感光单元用来记录同一位置的 100 个方向，在这种简单排布下，两个空间维度各只剩原来十分之一的采样点。

### 光谱、视锥细胞与同色异谱

沿一个方向把光按波长展开，就能看到它的光谱。[日光、白炽灯和荧光灯](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=43)的光谱功率分布（SPD）差异很大，经过视觉适应，它们照亮的白纸却都可能看起来是白的。

视网膜上的视杆细胞在弱光下很敏感。日常明亮环境中，颜色视觉主要依赖三类视锥细胞 S、M、L。它们分别对短、中、长波段比较敏感，响应范围有大量重叠。

![S、M、L 三类视锥细胞随波长变化的响应曲线](/images/game101/20-light-fields-color/p49-cones.png)
*同一束单色光可以同时引起几类视锥细胞的响应。一个视锥细胞并不专门识别某种颜色。 [第 20 讲 · p.49](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=49)*

把到眼睛的光谱记为 $S(\lambda)$，某类视锥的敏感度记为 $s_k(\lambda)$。只看这一层响应，可以写成

$$
c_k=\int S(\lambda)s_k(\lambda)\,\mathrm d\lambda
$$

整条光谱压成三个数，许多细节都丢了。两条不同光谱可以产生相同的三刺激值，在给定观察条件下看起来是同一种颜色，叫作**同色异谱**（metamerism）。显示器只要在自己的色域内匹配这样的视觉响应，就不必复现太阳或灯泡的完整光谱。

这也解释了为什么两件在店里看起来同色的衣服，到了阳光下却有区别。眼睛收到的光谱跟照明光谱和布料反射率都有关。换了照明，原先恰好相同的三组积分可能就不相同了。

#### 照明光谱与反射率

[两盏灯同时打开](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=44)，同一点收到的光谱可以按波长逐项相加。因为视锥响应模型是积分，两份刺激在这个线性模型里也能直接相加。换成一盏灯照一块布，忽略几何上的共同因子，反射光谱却是光源光谱 $S(\lambda)$ 乘上布料的反射率 $\rho(\lambda)$。

例如某盏灯在红光波段几乎没有输出，一块只强烈反射红光的布放在下面也会显得很暗。只知道布在白光下拍出的 RGB，通常推不出它换灯后的准确颜色，因为原先的三个数已经丢失了逐波长相乘所需要的信息。

### 配色实验与 CIE XYZ

[配色实验](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=60)把视野分成两半。一边放待匹配的单色光，另一边调三盏原色灯。有些单色光怎样调都配不出来，实验者就把其中一盏灯挪到待匹配的一侧。假如匹配结果是

$$
C+rR=gG+bB
$$

移项以后，$C=-rR+gG+bB$。负数记录的是那盏灯在实验的哪一侧。真实的灯仍然只发出正的光功率。

![CIE RGB 配色曲线中，红色曲线在部分波长区间低于零](/images/game101/20-light-fields-color/p70-matching.png)
*对照前面的视锥响应曲线。配色函数里可以有负数，两组曲线描述的是不同的实验。 [第 20 讲 · p.70](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=70)*

让待测的单色光从短波长扫到长波长，逐次记录匹配所需的系数，得到三条配色函数。CIE XYZ 对这组函数作了线性变换，选用一组假想原色，使可见光谱对应的三刺激值非负，其中 $Y$ 与亮度（luminance）对应。

任意光谱可以看成很多窄波段叠加在一起。对照 [CIE 发布的标准观察者数据](https://cie.co.at/datatable/cie-1931-colour-matching-functions-2-degree-observer)，以 $X$ 为例，

$$
X=k\int S(\lambda)\,\bar x(\lambda)\,\mathrm d\lambda
$$

$Y,Z$ 同理，$k$ 负责统一尺度。$\bar x,\bar y,\bar z$ 是 XYZ 系统的配色函数。它们和视网膜上三类视锥细胞的灵敏度曲线都能把光谱压成三个数，却使用了不同的坐标基。

#### 色度与亮度

将三个分量除以它们的和，可以把色度单独拿出来。

$$
\begin{aligned}
x&=\frac{X}{X+Y+Z}\\
y&=\frac{Y}{X+Y+Z}
\end{aligned}
$$

第三个归一化分量是 $1-x-y$。把光谱整体乘两倍，$x,y$ 不变，$Y$ 加倍。纯黑时分母为零，不能据此定义色度。

例如 $(X,Y,Z)=(20,30,50)$，色度为 $(0.2,0.3)$。给定这两个数，却可以配上无穷多种亮度。如果把 $Y=30$ 也存下来，就能从 $Y/y=100$ 找回总和，再乘以 $x$ 和 $1-x-y$ 恢复 $X=20,Z=50$。这就是把颜色记作 $xyY$ 的用处。

![CIE xy 色度图中，sRGB 三个原色的色度点围出一个三角形](/images/game101/20-light-fields-color/p78-gamut.png)
*连接两个原色得到可混合的线段，再加入第三个原色，就得到三角形区域。三角形外的颜色无法用这组三原色正值相加得到。 [第 20 讲 · p.78](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=78)*

#### 色域

将两束光相加，先相加的是它们的 $X,Y,Z$。令每束光三个分量之和分别为 $S_1,S_2$，混合后横坐标就是

$$
x=\frac{S_1 x_1+S_2 x_2}{S_1+S_2}
$$

纵坐标也按同样的权重组合。只要两束光的强度非负，混合色度就在线段上。三种原色的所有非负组合便落在上图的三角形里，也就是这组原色的色度范围。三角形外的一点，即使把屏幕亮度提高一倍，也不会因此落进来。反过来，色度在三角形内也只说明颜色方向能配出来，设备的最大亮度仍有限制。

同样一组三个 RGB 数值，在不同的原色、白点和编码方式下，表示的颜色也可能不同。

#### HSV、CIELAB 和 CMYK

- [HSV](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=80) 的色相沿色环变化，饱和度降到 0 就落到灰轴上，此时调色相不会改变颜色。$V$ 是 RGB 三通道中的最大值。纯蓝和纯绿都可以有 $V=1$，看起来却未必同样亮。
- [CIELAB](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=82) 相对于参考白点描述颜色。$L^*$ 表示明度，$a^*$ 沿绿到红的方向变化，$b^*$ 沿蓝到黄的方向变化。把距离设计得较接近人感到的色差，和让三束光按功率相加是两种不同的要求。
- [CMYK](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=97) 用油墨从白纸反射的光里减掉一部分。理想的青、品红、黄分别吸收红、绿、蓝，叠起来可以得到黑。实际油墨的吸收并不理想，三色叠印容易偏色，还要精确对齐。增加黑色油墨 K，深色和细小的黑字都更容易控制。

### 线性光照与 sRGB 编码

[第 6 讲](#像素覆盖率与多重采样)给三角形边缘做抗锯齿时要平均颜色，[第 9 讲](#纹素中心与双线性插值)过滤纹理时也要平均颜色。在计算前还得确认，手里的数值和光能是不是成正比。

一个像素一半被白色三角形覆盖，另一半是黑色背景，写到 8 位图像里应该是 128 吗？按覆盖率在线性空间里求平均是 $0.5$，再把它编码成 sRGB，得到

$$
\begin{aligned}
c&=1.055(0.5)^{1/2.4}-0.055\\
&\approx0.735
\end{aligned}
$$

将 $255c$ 四舍五入，得到 **188**。直接平均两个已经编码的数 $0$ 和 $255$，四舍五入得到 128。把 128 解码回去，线性值只有约 $0.216$。这就是为什么在线性化之前混合颜色，边缘可能发暗。

同理，[第 9 讲](#从纹理值算到像素亮度)算到的线性灰度 $0.194$，若直接按 sRGB 编码，写入 8 位图像的灰度值约为 **122**。

用 sRGB 编码的颜色贴图，参与光照、过滤和混合之前要恢复线性值。法线、粗糙度和深度等数据贴图则要按各自的编码读取。例如法线贴图的 $0.5$ 通过 $2c-1$ 恰好变成 0。若先做 sRGB 解码，$0.5$ 会变成约 $0.214$，还原后的法线就偏向了一侧。

#### sRGB 的分段函数

上面计算 188 用的是 [sRGB 传递函数](https://registry.color.org/rgb-registry/srgb)中较亮的一段。对范围在 $[0,1]$ 的线性分量 $L$，靠近黑色还有一段线性关系。两段的分界为 $L_0=0.0031308$，编码值 $c$ 满足

$$
c=\begin{cases}
12.92L & L\le L_0,\\
1.055L^{1/2.4}-0.055 & L>L_0.
\end{cases}
$$

幂函数那一段直接延伸到 0 会给出负值，斜率也越来越大。接上一小段直线就能使黑色仍编码成 0。反过来读一张纹理时，对编码值不超过 0.04045 的部分除以 12.92，其余才用 $((c+0.055)/1.055)^{2.4}$ 恢复。把整条曲线写成一个 2.2 次幂只能算近似。

### 对立色与负后像

把[课件第 85 页的图案](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=85)和接下来的一张白片连起来看。先看青色背景上的蓝色星星，再翻到白页。有时能短暂看到偏红的背景和偏黄的星星。白页各处发来的光几乎一样，之前看过什么却会影响眼下的感受，这种现象叫**负后像**。

前面讲三类视锥细胞，是在问不同波长的光被怎样接收。[对立色理论](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=83)又往后走了一步，考虑这些响应怎样被组合和比较。可以粗略地把信号分成明暗、红绿、黄蓝三组。持续受到一种颜色的刺激，视觉系统会发生适应。再看中性的白色时，各路响应暂时失去原来的平衡，就可能偏向另一侧。CIELAB 的两条色轴也借用了这种对立关系。

### 亮度与明暗感知

![绿色圆柱在棋盘上投下阴影，A 位于暗格，B 位于阴影中的亮格](/images/game101/20-light-fields-color/p89-checker.png)
*先判断 A 和 B 哪一个更亮。 [第 20 讲 · p.89](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=89)*
![遮掉棋盘和圆柱后只留下 A 和 B 两块灰色区域](/images/game101/20-light-fields-color/p94-isolated.png)
*去掉周围的格子和阴影，两个色块看起来接近了。 [第 20 讲 · p.94](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=94)*

A 和 B 的像素值相同。周围的格子和圆柱投下的阴影让人把 B 理解为阴影中的浅色格子。视觉系统在估计表面明暗时，也利用了周围的光照线索。

白墙被地毯映红，墙脚送到眼睛里的光谱真的变了。棋盘里 A、B 两格送到眼睛里的光却一样，差别来自我们对光照和表面颜色的判断。

## 第 21 讲 · 动画与模拟（关键帧、质点弹簧与运动学）

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf)

### 关键帧与运动曲线

[早期的动画圆盘](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=8)把动作拆成一系列略有区别的姿势，每帧要单独画。到了[计算机人脸动画](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=12)，同一张三维网格可以反复渲染，只要给出不同时间的形状和姿态。

以伸手拿杯子为例。可以给手腕指定几个时刻的位置，让它在第 1 秒碰到杯把。也可以控制肩和肘的角度，由骨架算出手腕的位置。袖口的晃动再交给物理模拟，就不必一帧一帧去画褶皱了。

只指定几个重要时刻的姿势，其他帧靠插值得到，这几个时刻对应的就是关键帧。

![同一组关键帧，上排用折线连接，下排用光滑曲线连接](/images/game101/21-animation/p20-keyframes.png)
*横轴为时间，纵轴为手腕的位置。两排在第二个蓝点处的位置相同，斜率不同。 [第 21 讲 · p.20](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=20)*

假设手腕在第 0、1、2 秒的位置分别是 0、10、10 cm。用直线连接，前一秒匀速前进，到了第 1 秒瞬间停下。若要让手在碰到杯把前就开始减速，可以用[第 11 讲](#曲线连接处的连续性)的办法控制曲线的末端切线。

例如只看第一秒，把经过的时间按这一秒归一化成 $u\in[0,1]$。比较两种插值（单位为 cm）。

$$
\begin{aligned}
x_1(u)&=10u\\
x_2(u)&=10(3u^2-2u^3)
\end{aligned}
$$

只看起点、中点和终点，手腕的位置完全相同。第二条曲线的导数却是 $60u(1-u)$，手从静止开始，中间最快，恰好在杯把处停下来。

改看 $u=1/4$ 这一帧，匀速运动已经走了 2.5 cm，第二条曲线只走了 1.5625 cm。到了中点，第二条曲线的速度是 15 cm/s，反而更快。调曲线的切线，控制的就是关键帧之间怎么加减速。遇到突然碰撞，反而可能需要保留速度的跳变。

### 质点弹簧系统

手在杯把处停住了，袖口还会继续晃一会儿。把布料离散成许多有质量的点，只有一部分点跟着手腕走，其他点的运动由受力决定。

弹簧两端各有一个质点 A、B。计算弹簧对 A 的作用力时，记从 A 指向 B 的单位向量为 $\mathbf e$，当前长度为 $\ell$，原长为 $\ell_0$，劲度系数为 $k$。

$$
\begin{aligned}
\ell&=\|\mathbf x_B-\mathbf x_A\|\\
\mathbf e&=\frac{\mathbf x_B-\mathbf x_A}{\ell}\\
\mathbf F_A&=k(\ell-\ell_0)\mathbf e
\end{aligned}
$$

假定两端没有重合。弹簧被拉长时，$\ell-\ell_0>0$，A 被拉向 B。弹簧受压时，系数为负，A 被推离 B。B 受到的力始终是 $-\mathbf F_A$。

从势能也能把力的方向推出来。令 $x=\ell-\ell_0$，弹性势能 $U=\tfrac12kx^2$。对 A 的位置求导时有 $\nabla_{\mathbf x_A}\ell=-\mathbf e$，所以 $\mathbf F_A=-\nabla_{\mathbf x_A}U=kx\mathbf e$。式子里的正号就来自这两个负号。

例如原长 0.5 m，当前长度 0.6 m，刚度为 $100\,\mathrm{N/m}$。弹力大小是 10 N，势能为 0.5 J。若 A、B 的质量分别是 1 kg 和 2 kg，只受这一对弹力时，加速度大小分别为 10 和 $5\,\mathrm{m/s^2}$，方向相反。

两端受到的力互相抵消，质心不会凭空加速。若没有其他耗散，释放出来的势能会转成动能，系统也就很难自己停下。

#### 相对速度与阻尼

如果 A、B 同时向右匀速移动，速度都很大，弹簧长度却没有变化。沿弹簧方向的相对速度才是长度的变化率。

$$
\dot\ell=(\mathbf v_B-\mathbf v_A)\cdot\mathbf e
$$

当弹簧还在伸长时，要把 A 往 B 的方向拉，阻止它们继续分开。因此 A 端的内部阻尼可写为 $\mathbf F_{d,A}=k_d\dot\ell\,\mathbf e$，另一端取反。两端一起平移，这项恰好为零。

还可以从能量检查符号。两端阻尼力做功的总功率是

$$
\begin{aligned}
P&=\mathbf F_{d,A}\cdot(\mathbf v_A-\mathbf v_B)\\
 &=-k_d\dot\ell^2\le 0
\end{aligned}
$$

只要 $k_d\ge 0$，无论弹簧伸长还是缩短，阻尼都不会往系统里添能量。全局阻尼常写成 $-c\mathbf v$，它还会减慢整根绳子的平移。

#### 布料中的拉伸、剪切与弯曲

![只沿水平和竖直方向连接弹簧的方格网](/images/game101/21-animation/p37-shear.png)
*推动上边，正方形可以变成平行四边形，四条边仍然等长。 [第 21 讲 · p.37](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=37)*
![每个方格再沿两条对角线添加弹簧](/images/game101/21-animation/p39-diagonal.png)
*四条边的长度没变，两条对角线却一长一短。这时已经有了恢复力。 [第 21 讲 · p.39](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=39)*

横竖方向的结构弹簧抵抗拉伸，对角线上的弹簧抵抗剪切。想让布料对折弯也有抵抗力，还可以[连接隔一个点的邻居](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=40)。把已有弹簧一味调硬，不能补出连接关系里根本没有约束的运动。

用边长为 1 的正方形检查。把顶边水平推开，同时让侧边转到与底边夹角 $60^\circ$，四条边仍长 1。两条对角线却从 $\sqrt2$ 变成了 $1$ 和 $\sqrt3$。只连四边时弹簧都没有伸缩，加入对角线后，一根受压、一根受拉。

模拟时要先在同一时刻的状态上累加所有力，再由 $\mathbf a=\mathbf F/m$ 求各个质点的加速度。固定端虽然不移动，和它相连的弹簧仍会给另一端施力。把一条弹簧的结果立刻写进位置，再去算下一条，遍历顺序就会影响整根绳子。

#### 有限元与弹簧模型

弹簧模型先选点与点怎样连接，再给每种连接指定刚度。若把网格沿另一个方向剖分，连线方向跟着改变，拉伸同一块布时测到的阻力也可能不同。[有限元法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=42)从连续材料的变形规律出发，把布划成小单元。每个单元比较当前形状和参考形状，以此估计拉伸、剪切等变形产生的能量，再由能量对顶点位置的变化求力。离散的网格仍在，材料性质由单元的变形来描述。

### 粒子系统

[粒子系统](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=45)记录每个粒子的位置、速度、质量，有时还记录颜色和寿命。烟花在空中炸开，生成一批初速度朝向不同方向的粒子。每一步累加重力、空气阻力等，更新速度和位置，寿命结束后移除。

烟花的粒子可以各算各的。若模拟星系，两个质点之间的引力大小是 $Gm_1m_2/r^2$，计算一个粒子的受力还得知道其他粒子的位置。

若有 $n$ 个粒子，每一对都检查一次，要算 $n(n-1)/2$ 对关系。以局部作用为主的流体或鸟群，可以先把粒子放进第 14 讲的空间网格，只查附近的格子。远处引力仍可能重要，不能直接照搬这一截断。

#### 鸟群的局部规则

[Boids](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=50) 给每只鸟三种局部倾向。距离太近时互相避让，方向偏离群体时向邻居的平均速度靠拢，快要落单时向邻居的中心靠近。它们分别决定间距、朝向和群体的聚集程度。

只保留向中心靠近，鸟会挤成一团。只保留速度对齐，已经分散的两群鸟即使朝同一方向飞，也没有靠拢的理由。把这些倾向加成一次速度变化，再对所有鸟同时更新，群体转弯的轨迹就可以从局部相互作用里产生。

### 正向运动学与逆向运动学

用两根杆模拟上臂和前臂，长度为 $\ell_1,\ell_2$。按图中的约定，从竖直的 $+z$ 轴朝 $+x$ 轴量出上臂的角度 $\theta_1$，再从上臂量出肘关节的相对转角 $\theta_2$。已知角度求手的位置，就是**正向运动学**（FK）。

![两段机械臂从肩部到肘部再到末端，第二个关节角以第一段为参考](/images/game101/21-animation/p56-fk.png)
*上臂转动会带着前臂一起转，所以前臂相对世界的角度是两个关节角之和。 [第 21 讲 · p.56](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=56)*

$$
\begin{aligned}
p_z&=\ell_1\cos\theta_1+\ell_2\cos(\theta_1+\theta_2)\\
p_x&=\ell_1\sin\theta_1+\ell_2\sin(\theta_1+\theta_2)
\end{aligned}
$$

两个角度都为零时，手在肩的正上方，$p_x=0$。这里横坐标用正弦，正是因为角度从竖直方向量起。

给定杯把的位置，反过来求能让手碰到它的关节角，就是**逆向运动学**（IK）。记肩到杯把的距离为 $r$，把上面两式平方相加，可以消掉整条手臂的朝向。

$$
\cos\theta_2=\frac{r^2-\ell_1^2-\ell_2^2}{2\ell_1\ell_2}
$$

![两段长度固定的手臂以两个不同的肘部姿势够到同一目标](/images/game101/21-animation/p64-ik.png)
*末端重合，肘却可以在连线的两侧。目标点本身无法决定选哪一种姿势。 [第 21 讲 · p.64](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=64)*

把 $\cos\theta_2$ 限制在 $[-1,1]$，就能看出手臂能到达的范围。

$$
|\ell_1-\ell_2|\le r\le\ell_1+\ell_2
$$

外面那圈够不到很直观，容易忽略的是里面还有一圈。上臂和前臂不一样长时，即使肘关节完全折叠，手和肩也还差两段长度之差。

若两段手臂各长 1，杯把在 $(p_x,p_z)=(1,1)$，就有 $\cos\theta_2=0$。可以先向上伸，再向右弯，也可以先向右伸，再向上弯。手的位置一样，肘的位置却差了一大截。动画里要结合关节限位和上一帧的姿势选解，否则手一直抓着杯把，肘部却可能突然翻到另一侧。

#### 数值 IK

肩、肘、手腕都能转动时，末端位置的方程很难直接反解。把所有关节角写成 $\boldsymbol\theta$，正向运动学记为 $F$，杯把位置为 $\mathbf p^*$。在[数值 IK](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=67)里，先从上一帧的姿势出发，看看手离目标还差多少。

$$
E(\boldsymbol\theta)=\tfrac12
\|F(\boldsymbol\theta)-\mathbf p^*\|^2
$$

$J$ 是末端位置对关节角的雅可比矩阵。只转动一个关节时，手会往哪里动，就看 $J$ 对应的那一列。用链式法则求导，

$$
\nabla E=J^\top(F(\boldsymbol\theta)-\mathbf p^*)
$$

沿负梯度调整关节角，再做一遍正向运动学。多解时可以额外惩罚偏离上一帧太多的姿势，或给肘部一个偏好的弯曲方向。手能碰到杯把，并不保证肩膀有足够的力气提起杯子，受力问题还要单独考虑。

#### 手臂伸直时的奇异姿势

让上面两根单位长的杆都竖直向上。按 $(p_x,p_z)$ 排坐标，手在 $(0,2)$，杯把就在下方的 $(0,1)$。对刚才的正弦和余弦求导，在两个角都为零处得到

$$
J=\begin{bmatrix}2&1\\0&0\end{bmatrix},
\quad
J^\top\begin{bmatrix}0\\1\end{bmatrix}
=\begin{bmatrix}0\\0\end{bmatrix}
$$

肩稍微转一点，两根杆都会动。肘稍微转一点，只有第二根杆会动。但手的瞬时运动都沿水平方向，竖直方向的位移要到二阶才看得出来。此时位置差了整整 1 个单位，梯度下降却给不出第一步。这是手臂伸直时的一个**奇异姿势**。

把肩转到 $-60^\circ$，肘相对转 $120^\circ$，两段水平位移抵消，竖直位移各为 $1/2$，手刚好落在目标上。实际求解时，让肘一开始就微微弯曲，往往比从完全伸直开始容易。再往前一步，[课件里的风格化 IK](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=68)从[动作样本](https://www.cs.toronto.edu/~jacobson/seminar/grochow-et-al-2004.pdf)学习常见姿势。手的位置只给出一部分约束，肩、肘和躯干如何配合，还可以参考同类动作。

### 骨骼蒙皮与表情混合

绑定（rigging）提供了一组可以操纵角色的控制器。骨骼蒙皮则决定了转动这些骨骼时，网格上的每个顶点跟着哪几根骨骼走。

#### 线性混合蒙皮（LBS）

前臂中部的顶点可以跟随前臂转动，肘部附近的顶点同时受上臂和前臂影响。线性混合蒙皮让每根骨骼分别变换同一个顶点，再把结果加权平均。

写成矩阵时，设 $B_j$ 把第 $j$ 根骨骼在绑定姿势的局部坐标变到模型坐标，$G_j(t)$ 是当前姿势的对应变换。对绑定时的齐次顶点 $\bar p$，

$$
\bar p(t)=\sum_j w_j G_j(t)B_j^{-1}\bar p
$$

先用 $B_j^{-1}$ 找到顶点相对该骨骼的位置，再让当前骨骼把它带回模型空间。若所有骨骼都回到绑定姿势，每一项里的两个矩阵就相消，只要权重之和为 1，网格也会准确回到原位。

但对位置直接求平均有时会损失体积。想象一根圆杆沿自身轴线扭转，一端固定，另一端旋转 $180^\circ$。表面一点的两个候选位置恰好在圆截面的一条直径两端。若各取一半，顶点就落到了圆心。

#### 表情混合（Blend Shapes）

从中性脸 $V_0$ 出发，把每个表情网格 $V_i$ 相对于中性脸的位移按权重叠加。

$$
V(t)=V_0+\sum_i w_i(t)(V_i-V_0)
$$

![同一个角色的两幅面部图，左侧是变形网格，右侧是着色结果](/images/game101/21-animation/p73-blend.png)
*想判断一个表情控制得好不好，可以先看唇角和眼睑处的网格怎样运动，再看最终着色。 [第 21 讲 · p.73](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=73)*

这里正好能看出，做人脸重建时为什么会关心网格有没有统一的拓扑和顶点对应。$V_i-V_0$ 是逐顶点相减的。如果中性脸的第 $j$ 个顶点在嘴角，微笑时第 $j$ 个点却到了嘴角旁边的皮肤上，差值里就混入了对应误差。即使单看两张网格都很像真人，插值时嘴角也会跑偏。

例如一个嘴角在微笑时向右移 2 mm、向上移 4 mm，张嘴时向下移 6 mm。给微笑 0.5、张嘴 0.25 的权重，合成位移就是 $(1,0.5)$ mm。

和上面的蒙皮权重不同，这两个数不需要加起来等于 1。蒙皮混合的是变换后的位置，这里叠加的是相对中性脸的位移。它也假设两个动作互不影响，如果张嘴会牵动微笑幅度，这个近似就会有误差。

### 动作捕捉与重定向

[动作捕捉](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=78)可以记录真人的运动，再拟合到角色的骨架或表情参数上。演员和角色的脸型不同，标记点也可能被遮住。把观测转换成能编辑的控制参数，才能在保留表演细节的同时调整动作。

[光学动作捕捉](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=78)让多台相机同时观测反光标记。单台相机只知道标记在哪条视线上，两台及以上相机认出同一个标记后，才能用三角测量恢复三维位置。手掌挡住脸时，有些点只剩一个视角可见，嘴角也可能和旁边的点交换身份。即使每一帧的位置误差很小，连起来看仍会冒出跳动。

再把演员的动作转到一只手臂更短的角色上。照搬肩和肘的角度，手可能停在杯把前面几厘米。可以先保留捕捉到的节奏，再用 IK 约束接触的那几帧。脸上的视线、眨眼和口型也要彼此配合。越接近真实的人脸，嘴已经笑起来、眼睛却没有相应变化这样的不协调就越显眼。

[课件最后的制作流程](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=83)把这些工作放在同一段镜头里。分镜先定动作和机位，建模与绑定提供可控制的角色，动画和模拟决定每一帧的姿势，灯光、渲染和合成再把它变成画面。若手在杯把上打滑，应该先回到姿势和接触约束去找原因。

## 第 22 讲 · 动画与模拟（数值积分、刚体与流体）

[官方课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_22.pdf)

### 数值积分与显式欧拉法

[上一讲](#质点弹簧系统)算出了弹簧对质点的力。力决定的是这一瞬间的加速度，动画需要的却是下一帧的位置。中间还差一次时间推进。

把位置和速度合在一起，记作状态 $y=(\mathbf x,\mathbf v)$。根据牛顿第二定律，状态随时间的变化率是

$$
\begin{aligned}
\dot{\mathbf x}&=\mathbf v\\
\dot{\mathbf v}&=\mathbf F(\mathbf x,\mathbf v,t)/m
\end{aligned}
$$

已知初始状态，沿着这个变化率往前推，就是[常微分方程（ODE）](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_22.pdf#page=5)的**初值问题**。最直接的近似是把当前的变化率用满一整步。取步长 $h$，得到显式欧拉法（Explicit Euler）。

$$
\begin{aligned}
\mathbf x_{n+1}&=\mathbf x_n+h\mathbf v_n\\
\mathbf v_{n+1}&=\mathbf v_n+h\mathbf a_n
\end{aligned}
$$

![从同一初值出发，欧拉法用两种步长沿切线前进，逐渐偏离真实轨迹](/images/game101/22-simulation/p8-euler.png)
*沿切线走得越远，下一步的起点就可能偏得越多。 [第 22 讲 · p.8](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_22.pdf#page=8)*

#### 显式欧拉法的能量误差

桌面上有一根水平弹簧，一头固定，另一头拴着小球。忽略阻尼，把平衡位置记作 $x=0$，选取合适的单位使质量和劲度系数都等于 1。这时 $a=-x$，总能量 $E=(x^2+v^2)/2$。如果能量守恒，轨迹在 $(x,v)$ 平面上应该是个圆。

从 $x=1,v=0$ 松手，取 $h=0.1$。第一步有个很奇怪的结果。小球初速度为零，算出的位置还是 1。加速度却是 $-1$，所以新速度为 $-0.1$。弹簧的势能一点没少，小球已经多了一份动能。

把任意一步的更新式代回能量，交叉项恰好抵消。

$$
\begin{aligned}
2E_{n+1}
&=(x_n+hv_n)^2\\
&\quad+(v_n-hx_n)^2\\
&=(1+h^2)(x_n^2+v_n^2)
\end{aligned}
$$

每一步只多出 1%，100 步后能量却变成了原来的 $1.01^{100}\approx2.70$ 倍。对这个无阻尼振子，只要步长固定且大于零，显式欧拉法就会不断增加能量。减小步长可以让它在同一段时间里偏得少些。

### 半隐式欧拉法与隐式欧拉法

显式欧拉法的两行都读上一步的状态。只把次序改成先求速度，再用**新速度**更新位置，就得到半隐式欧拉法。

$$
\begin{aligned}
v_{n+1}&=v_n-hx_n\\
x_{n+1}&=x_n+hv_{n+1}
\end{aligned}
$$

第一步位置变成 $0.99$，能量从 $0.5$ 变成 $0.49505$，后面还会再升回来。在这个例子中，$0<h<2$ 时能量在一个有限范围里波动。一般的单弹簧有固有角频率 $\omega=\sqrt{k/m}$，对应条件是 $h\omega<2$。

#### 半隐式欧拉法的步长限制

用 $v_n=(x_n-x_{n-1})/h$ 消掉速度，代入 $\ddot x=-\omega^2 x$ 对应的半隐式更新，得到

$$
x_{n+1}=(2-h^2\omega^2)x_n-x_{n-1}
$$

若离散解也能写成 $x_n=A\cos(n\phi+\delta)$，对照余弦和角公式，中间的系数应等于 $2\cos\phi$。只要 $0<h\omega<2$，就能找到这样的振动角度。超过 2，系数小于 $-2$，一般初值下会出现振幅不断放大的交替振动。边界 $h\omega=2$ 对应重根 $-1$，振幅也可能随步数线性增长。

即使仍在稳定范围内，$\phi$ 也未必等于真实一步应转过的 $h\omega$，时间一长，相位就会错开。

把弹簧的劲度系数调成 4 倍，振动频率就翻倍。想让每个周期仍有同样多的步数，步长就得减半。整条绳子有多种振动模式，其中振得最快的尤其值得留意。

#### 隐式欧拉法的数值耗散

若连加速度也取下一时刻的值，两条式子就要一起解。仍取 $m=k=1$，

$$
\begin{aligned}
x_{n+1}&=x_n+hv_{n+1}\\
v_{n+1}&=v_n-hx_{n+1}
\end{aligned}
$$

把旧状态写成新状态的函数，再将两式平方相加，这一次得到 $E_{n+1}=E_n/(1+h^2)$。即使没有物理阻尼，数值方法本身也在耗散能量。

对于非线性的力，下一步的未知状态出现在力的表达式里，通常需要用牛顿法等迭代求解。隐式欧拉法在刚性问题中允许使用较大的步长，但步长过大时，数值耗散也会明显改变轨迹。

#### 用牛顿法求下一步的位置

把回复力换成 $-x^3$，仍从 $x_0=1,v_0=0$ 出发。若猜下一步的位置是 $s$，按新的受力计算速度会得到 $v_1=-hs^3$，由速度反推的位置又应该是 $1-h^2s^3$。让猜测和推算的位置一致，就要解

$$
g(s)=s+h^2s^3-1=0
$$

[隐式欧拉法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_22.pdf#page=18)把前进一步变成了一次求根。牛顿法用当前猜测处的切线和横轴的交点作为新猜测。取 $h=0.1$，先猜 $s=1$，第一次修正得到

$$
\begin{aligned}
s_{\rm new}&=1-\frac{g(1)}{g'(1)}\\
&=1-\frac{0.01}{1.03}\approx0.99029
\end{aligned}
$$

将它代回 $g$，残差就从 $0.01$ 降到了约 $2.8\times10^{-6}$。还不够小就再迭代。这里的迭代都发生在**同一个时间步内**，每改一次猜测并不会让动画多走一帧。

#### 三种欧拉法的能量变化

回到线性回复力 $-x$，把条件固定为 $x_0=1,v_0=0,h=0.1$。同样走 100 步，对比总能量和初始能量的比值。

| 更新方式 | 第 1 步的 $(x,v)$ | 第 100 步的 $E/E_0$ |
| --- | --- | ---: |
| 显式欧拉 | $(1,-0.1)$ | 2.705 |
| 先更新速度的半隐式欧拉 | $(0.99,-0.1)$ | 0.956 |
| 隐式欧拉 | $(1/1.01,-0.1/1.01)$ | 0.370 |
| 解析解 | $(\cos0.1,-\sin0.1)$ | 1 |

同一根没有阻尼的弹簧，第一种算法让它越弹越高，第三种却让它渐渐停下来了。所以只看模拟有没有发散还不够，还得看振幅、周期，以及减小步长后结果是否靠近解析解。

### 中点法、修正欧拉法与 RK4

![在方向场里先用起点斜率找到半步位置，再按中点斜率从原点前进一步](/images/game101/22-simulation/p14-midpoint.png)
*试走半步是为了估计这一段中间的方向。真正更新时，仍从这一步的起点出发。 [第 22 讲 · p.14](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_22.pdf#page=14)*

把状态方程简写为 $\dot y=F(t,y)$。当状态由位置和速度组成时，斜率里既有速度也有加速度。令初始斜率为 $k_1=F(t_n,y_n)$。[中点法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_22.pdf#page=14)先用它试走半步，再用中点处估出的斜率走完整步。

$$
\begin{aligned}
y_m&=y_n+\tfrac h2 k_1\\
y_{n+1}&=y_n+hF(t_n+h/2,y_m)
\end{aligned}
$$

第二行的起点仍是 $y_n$。换成[修正欧拉法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_22.pdf#page=15)，就沿初始斜率走到预测终点，再把两端的斜率平均。

$$
\begin{aligned}
\tilde y&=y_n+h k_1\\
k_e&=F(t_n+h,\tilde y)\\
y_{n+1}&=y_n+\tfrac h2(k_1+k_e)
\end{aligned}
$$

从 $(1,0)$ 开始算这根弹簧，$F(x,v)=(v,-x)$。中点法先预测 $(1,-0.05)$，再用斜率 $(-0.05,-1)$ 一步走到 $(0.995,-0.1)$。修正欧拉法预测终点 $(1,-0.1)$，两端斜率的平均恰好也是 $(-0.05,-1)$。

这个例子里相等，是因为变化率对状态是线性的。换成非线性的力，两种算法通常会给出不同的结果。

#### 四阶 Runge–Kutta 方法

[经典四阶 Runge–Kutta 方法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_22.pdf#page=20)先在起点取一次斜率，在中点用两种预测各取一次，最后在终点取一次。为看清它们的关系，先假设 $F$ 不显含时间。

$$
\begin{aligned}
k_1&=F(y_n)\\
k_2&=F(y_n+hk_1/2)\\
k_3&=F(y_n+hk_2/2)\\
k_4&=F(y_n+hk_3)
\end{aligned}
$$

把四个斜率按 $1:2:2:1$ 做加权平均，再乘步长加到原状态上。沿用刚才的第一步，结果约为 $(0.9950042,-0.0998333)$，已很接近解析解。四次求力都花时间，实际比较时还得看同样的计算量能推进多少物理时间。

#### 误差、步长与稳定性

同一段时间走两遍。一次走一大步，另一次走两个半步。如果两次的终点差得很远，就缩短步长重算。这是自适应步长的一种做法。

以 $x_0=1,v_0=0$ 的弹簧为例。一次显式欧拉走 $h=0.1$，得到 $(1,-0.1)$。分成两个半步，第一步先得到 $(1,-0.05)$，第二步得到 $(0.9975,-0.1)$。两个结果相差的 $0.0025$ 可以用来估计这一段的离散误差。注意，用两次近似之间的差判断步长是否合适，并不要求我们预先知道精确轨迹。

对足够光滑的解，显式欧拉法从正确起点走一步的局部误差是 $O(h^2)$。要走完固定时间，步数与 $1/h$ 成正比，累积的全局误差通常为 $O(h)$。比较不同步长时，要看**同一个物理时刻**的结果。

显式和隐式欧拉都是一阶方法，但同一根弹簧用前者能量增加，用后者能量减少。误差阶只说明步长已经足够小时，继续减小步长，误差会怎样下降。解足够光滑时，中点法和修正欧拉法的全局误差通常为二阶，经典 RK4 为四阶。这不代表任意放大步长仍然稳定。

### Verlet 积分与位置约束

模拟一段几乎不能伸长的绳子，最直接的想法是把弹簧调得很硬。但前面算过，刚度越大，允许的步长越小。另一种做法是先预测位置，再把不符合绳长的点移回来。

位置 Verlet 直接从位置推下一步。以当前时刻为中心，分别向前、向后作一次泰勒展开，再将两式相加。速度项符号相反，恰好抵消，加速度项同号，得到

$$
x_{n+1}=x_n+(x_n-x_{n-1})+a_nh^2
$$

上一步走过的位移 $x_n-x_{n-1}$ 保留了惯性。若只知道初始速度，还得构造一个与初始状态一致的上一步位置。匀加速运动可以直接回推，$x_{-1}=x_0-hv_0+\tfrac12a_0h^2$。

例如从静止开始自由落体，取向下为正。若直接令 $x_{-1}=x_0$，第一步就会下落 $gh^2$。用上面的初值，第一步恰好下落 $\tfrac12gh^2$。只差一个初始化，第一步的位移就能差一倍。

#### 距离约束

假设两个等质量、都能自由移动的点，预测后相距 1.2 m，目标长度为 1 m。沿连线各往中间挪 0.1 m，长度恢复，质心也没有移动。若其中一端固定，另一端就得独自移动 0.2 m。一条绳上还要反复处理这些约束，因为刚拉近这一对，旁边那一对又可能被拉长了。

若 A 比 B 重三倍，还让两端各移一半，质心就会变化。记两点质量的倒数为 $w_A,w_B$，多出的长度为 $\Delta\ell$，从 A 指向 B 的单位向量为 $\mathbf e$。按逆质量分配修正量，

$$
\begin{aligned}
\Delta\mathbf x_A
&=\frac{w_A}{w_A+w_B}\Delta\ell\,\mathbf e\\
\Delta\mathbf x_B
&=-\frac{w_B}{w_A+w_B}\Delta\ell\,\mathbf e
\end{aligned}
$$

于是 A 移动 0.05 m，B 移动 0.15 m，两个质量乘位移的和为零。把固定端的逆质量设为零，公式自然把全部修正交给另一端。

最后用 $(\mathbf x_{n+1}-\mathbf x_n)/h$ 重建速度。若还保留预测时向外拉开的速度，下一步刚开始，绳子就会被它再次拉长。投影约束也可能改变动能，单独使用 Verlet 和额外做位置修正是两步不同的计算。

### 刚体的平移与转动

绳子需要约束相邻点的距离，刚体上任意两点的距离都得保持不变。知道一个杯子的质心位置和朝向，就能算出杯把在哪，没必要把每对点都连上弹簧。

例如把质心固定在原点，让杯子绕竖直的 $z$ 轴转过 $90^\circ$。杯把相对质心的位置从 $(1,0,0)$ 变为 $(0,1,0)$。若在世界坐标里直接插值两个位置，中点 $(0.5,0.5,0)$ 离质心只有 $\sqrt{2}/2$。

若先把杯子转过 $45^\circ$ 再求杯把的位置，距离仍为 1。这就是为什么刚体动画要对整体的位置和朝向插值。

用质心 $c$ 和旋转矩阵 $R$ 表示刚体，杯把上一点的局部坐标为 $p$，世界位置就是 $c+Rp$。合力改变质心的运动，力矩改变角动量。力 $\mathbf F$ 施加在世界位置 $x$，相对于质心的力矩为 $(x-c)\times\mathbf F$。力的作用线穿过质心时，力矩为零。把同样的力移到杯把上，作用线偏离质心，就会引起转动。

### 流体的拉格朗日和欧拉描述

杯子倾斜，水从杯口流出来。同一批水在不断更换邻居，描述这段运动有两种视角。

![摄影师跟随同一只鸟运动，或留在固定地点记录先后经过的鸟](/images/game101/22-simulation/p25-fluid.png)
*跟着一只鸟飞，得到它的轨迹。守在同一个位置，得到不同时刻经过这里的鸟的状态。 [第 22 讲 · p.25](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_22.pdf#page=25)*

- **拉格朗日视角**跟着一小团水走，记录它的位置、速度和携带的物质。
- **欧拉视角**把网格固定在空间里，记录水流经过各个位置时的速度、密度等量。

#### 基于位置的流体模拟（PBF）

把水近似成不可压缩流体时，要保持的是随水团运动的局部密度，水团的形状仍然可以改变。课上的[基于位置的方法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_22.pdf#page=24)先预测粒子位置，再检查周围粒子是否挤得过密，根据密度对位置的梯度修正粒子位置。

这里和[上一讲的布料](#布料中的拉伸剪切与弯曲)有个区别。布料上的两个相邻点，下一帧仍由同一根弹簧连接。水里的两粒示踪剂却能越漂越远，原来的位置由别的水补上。如果把最初相邻的水粒子一直拴在一起，水就很难流动了。

[基于位置的流体模拟](https://mmacklin.com/pbf_sig_preprint.pdf)常用邻居的质量估计密度。给定一团粒子，离得近的邻居权重大，超过作用范围的权重为零。

$$
\begin{aligned}
\rho_i&=\sum_j m_j W(\mathbf x_i-\mathbf x_j,h_s)\\
C_i&=\rho_i/\rho_0-1
\end{aligned}
$$

$h_s$ 是空间上的核半径，$\rho_0$ 是目标密度。$C_i>0$ 意味着局部太挤。移动一个粒子会同时改变好几个邻居的密度，所以要用各个约束对位置的梯度分配修正量，再迭代检查。

#### 物质点法（MPM）

物质点法把两种视角合在一起。粒子把质量、动量等传给周围网格节点，在网格上计算受力、更新速度、处理边界，再把更新结果插值回粒子。粒子带着材料状态继续移动。

![物质点法模拟锅里逐渐熔化的兔子，形状随材料状态改变](/images/game101/22-simulation/p26-mpm.png)
*兔子的轮廓会消失，材料还要继续运动。用粒子保存材料信息，就可以让计算用的网格每一步重新建立。 [第 22 讲 · p.26](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_22.pdf#page=26)*

以两个粒子向同一个网格节点传值为例。若它们分给节点的质量分别是 1 和 3，速度为 4 和 0，节点收到的总质量是 4，总动量也是 4，节点速度应为 1。若直接平均两个速度就会得到 2，传上去的动量已经不对了。网格方便在同一处汇总附近材料的作用，粒子则在离开网格节点之后仍能带走自己的材料和变形信息。

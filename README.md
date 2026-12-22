# 月读 · 灯海漫游

[进入月读空间](https://yachiyo.hk/roam/) · [阅读开发手记](https://yachiyo.hk/articles/383)

从海上鸟居出发，沿长桥走到花灯街，或飞过屋脊，去望月楼旁的栈桥搭船。打开右上角的漫游选项，选择「随镜漫游」即可观看一分钟的自动导览。移动或拖动画面可以随时接管视角。

![月夜的海上鸟居与鲸群](docs/lantern-bay.jpg)

## 本地运行

在仓库根目录运行以下命令，然后打开 [本地场景](http://127.0.0.1:8080/)。

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

使用支持 WebGL 2 的浏览器并开启图形加速。场景使用原生 JavaScript 模块和 Web Worker，无需安装前端依赖。请通过本地服务加载分块版，直接双击 `site/index.html` 可能会被浏览器拦截。

## 操作

| 操作 | 桌面端 |
| --- | --- |
| 行走、加速 | W A S D、Shift |
| 环顾、变焦 | 拖动、滚轮 |
| 沿路前往 | 双击地面，或按 M 打开地图选点 |
| 飞行、升降 | F 切换飞行，E 上升，Q 下降或下潜 |
| 取景、隐藏界面 | P、H |
| 切换天色、海上花火 | Z、K |

手机上用左侧摇杆移动，拖动右侧环顾，双指缩放。飞行时可用右侧按钮调整高度。

## 项目结构

| 路径 | 内容 |
| --- | --- |
| [site/index.html](site/index.html) | 入口和操作面板 |
| [site/js/](site/js/) | 场景加载、地图分块解码、渲染、移动及声音 |
| [site/shaders/](site/shaders/) | GLSL 着色器 |
| [site/world/](site/world/) | 场景几何、灯光、导航和动画数据 |
| [site/media/](site/media/) · [site/audio/](site/audio/) | 纹理、图像、影片、配乐和环境声 |
| [site/styles/](site/styles/) | 桌面和触屏界面样式 |

本仓库保存第 13 版 WebGL 漫游场景。静态托管时将 `site/` 里的内容放在同一目录下，保留子目录结构和网址末尾的斜杠。修改场景资源时，需同步更新 [资源清单](site/js/inventory.js) 中对应的字节数和校验值。

## 作品与素材

《月读》取材于《超时空辉夜姬！》，为非官方、非商业同人创作。配乐为《川音》。月面数据来自 NASA、GSFC 和 Arizona State University，木石与灰泥扫描材质来自 Poly Haven。

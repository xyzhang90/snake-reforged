"""生成软著申请用的两份文档：源代码文档（50 行/页）+ 软件说明书。

用法：python scripts/make-copyright-docs.py
输出：软著材料/蛇行重铸V1.0-源代码.pdf、软著材料/蛇行重铸V1.0-软件说明书.pdf
"""

import os
import sys

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "软著材料")
SOFTWARE = "蛇行重铸"
VERSION = "V1.0"

FONT_DIR = r"C:\Windows\Fonts"
pdfmetrics.registerFont(TTFont("SimSun", os.path.join(FONT_DIR, "simsun.ttc"), subfontIndex=0))
pdfmetrics.registerFont(TTFont("SimHei", os.path.join(FONT_DIR, "simhei.ttf")))

PAGE_W, PAGE_H = A4
LEFT = 55
RIGHT = 55
TOP = 62
BOTTOM = 55

# ---------------------------------------------------------------- 源代码文档

SOURCE_FILES = [
    ("src/game.ts", "核心玩法逻辑（蛇、食物、障碍、计分、碰撞判定）", "//"),
    ("src/renderer.ts", "渲染层（插值、粒子、拖尾、屏幕震动）", "//"),
    ("src/main.ts", "网页版状态机与界面交互", "//"),
    ("src/audio.ts", "音效合成", "//"),
    ("src/storage.ts", "本地排行榜与设置存储", "//"),
    ("src/styles.css", "界面样式", "/*"),
    ("douyin/src/main.ts", "小游戏入口（Canvas 自绘界面）", "//"),
    ("douyin/src/platform.ts", "小游戏运行时封装（屏幕、存储、震动、音效）", "//"),
]

LINE_HEIGHT = 13.0
FONT_SIZE = 9.0
LINES_PER_PAGE = 50


def text_width(s: str, size: float) -> float:
    """按半角 / 全角估算宽度，用于折行。"""
    w = 0.0
    for ch in s:
        w += size if ord(ch) > 0x2E80 else size * 0.5
    return w


def wrap_line(line: str, max_width: float) -> list[str]:
    if not line.strip():
        return [""]
    out, buf, width = [], "", 0.0
    for ch in line:
        cw = FONT_SIZE if ord(ch) > 0x2E80 else FONT_SIZE * 0.5
        if width + cw > max_width and buf:
            out.append(buf)
            buf, width = "", 0.0
        buf += ch
        width += cw
    out.append(buf)
    return out


def collect_source_lines() -> list[str]:
    lines: list[str] = []
    max_width = PAGE_W - LEFT - RIGHT - 4
    for path, desc, comment in SOURCE_FILES:
        full = os.path.join(ROOT, path)
        with open(full, encoding="utf-8") as fh:
            raw = fh.read().splitlines()
        if comment == "/*":
            head = f"/* ===== {path}  {desc} ===== */"
        else:
            head = f"// ===== {path}  {desc} ====="
        lines.extend(wrap_line(head, max_width))
        for raw_line in raw:
            lines.extend(wrap_line(raw_line.replace("\t", "    "), max_width))
        lines.append("")
    return lines


def build_source_pdf() -> tuple[str, int]:
    lines = collect_source_lines()
    total_pages = (len(lines) + LINES_PER_PAGE - 1) // LINES_PER_PAGE
    path = os.path.join(OUT, f"{SOFTWARE}{VERSION}-源代码.pdf")
    c = canvas.Canvas(path, pagesize=A4)
    c.setTitle(f"{SOFTWARE}{VERSION} 源代码")
    c.setAuthor("张曦尧")

    for page_index in range(total_pages):
        chunk = lines[page_index * LINES_PER_PAGE : (page_index + 1) * LINES_PER_PAGE]
        # 页眉
        c.setFont("SimSun", 8.5)
        c.drawString(LEFT, PAGE_H - 34, f"软件名称：{SOFTWARE}    版本号：{VERSION}    源程序")
        c.drawRightString(PAGE_W - RIGHT, PAGE_H - 34, f"第 {page_index + 1} 页")
        c.setStrokeColor(colors.HexColor("#9aa4b2"))
        c.setLineWidth(0.5)
        c.line(LEFT, PAGE_H - 40, PAGE_W - RIGHT, PAGE_H - 40)

        c.setFont("SimSun", FONT_SIZE)
        y = PAGE_H - TOP
        for chunk_line in chunk:
            c.drawString(LEFT, y, chunk_line)
            y -= LINE_HEIGHT
        c.showPage()

    c.save()
    return path, total_pages


# ---------------------------------------------------------------- 软件说明书

BODY = ParagraphStyle(
    "body",
    fontName="SimSun",
    fontSize=10.5,
    leading=18,
    firstLineIndent=21,
    alignment=TA_JUSTIFY,
    spaceAfter=6,
)
H1 = ParagraphStyle(
    "h1",
    fontName="SimHei",
    fontSize=14,
    leading=24,
    spaceBefore=14,
    spaceAfter=10,
)
H2 = ParagraphStyle(
    "h2",
    fontName="SimHei",
    fontSize=11.5,
    leading=20,
    spaceBefore=10,
    spaceAfter=6,
)
CAPTION = ParagraphStyle(
    "caption", fontName="SimSun", fontSize=9, leading=14, alignment=TA_CENTER, spaceBefore=4
)
COVER_TITLE = ParagraphStyle(
    "cover_title", fontName="SimHei", fontSize=30, leading=44, alignment=TA_CENTER
)
COVER_SUB = ParagraphStyle(
    "cover_sub", fontName="SimSun", fontSize=13, leading=26, alignment=TA_CENTER
)
COVER_INFO = ParagraphStyle(
    "cover_info", fontName="SimSun", fontSize=11, leading=24, alignment=TA_LEFT
)


def table(data, widths, header=True) -> Table:
    style = [
        ("FONTNAME", (0, 0), (-1, -1), "SimSun"),
        ("FONTSIZE", (0, 0), (-1, -1), 9.5),
        ("LEADING", (0, 0), (-1, -1), 15),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#9aa4b2")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("ALIGN", (0, 0), (-1, -1), "LEFT"),
    ]
    if header:
        style += [
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e9eef5")),
            ("FONTNAME", (0, 0), (-1, 0), "SimHei"),
        ]
    t = Table(data, colWidths=widths, repeatRows=1 if header else 0)
    t.setStyle(TableStyle(style))
    return t


def manual_story() -> list:
    s = []
    # 封面
    s.append(Spacer(1, 90))
    s.append(Paragraph(f"{SOFTWARE}", COVER_TITLE))
    s.append(Spacer(1, 10))
    s.append(Paragraph(f"软件说明书（用户手册）　{VERSION}", COVER_SUB))
    s.append(Spacer(1, 120))
    s.append(Paragraph("著作权人：张曦尧", COVER_INFO))
    s.append(Paragraph("软件名称：蛇行重铸", COVER_INFO))
    s.append(Paragraph("版本号：V1.0", COVER_INFO))
    s.append(Paragraph("开发完成日期：2026 年 12 月 07 日", COVER_INFO))
    s.append(Paragraph("文档类型：软件说明书（用户手册）", COVER_INFO))
    s.append(Paragraph("开发语言：TypeScript、HTML、CSS", COVER_INFO))
    s.append(PageBreak())

    # 目录
    s.append(Paragraph("目　录", H1))
    for item in [
        "一、软件概述",
        "二、运行环境与安装",
        "三、功能模块划分",
        "四、界面结构与操作说明",
        "五、游戏规则与计分方式",
        "六、音效说明",
        "七、数据存储与排行榜",
        "八、异常处理与降级策略",
        "九、版本与维护说明",
        "十、常见问题",
        "十一、参数与验证清单",
    ]:
        s.append(Paragraph(item, ParagraphStyle("toc", fontName="SimSun", fontSize=11, leading=24, leftIndent=10)))
    s.append(PageBreak())

    # 一
    s.append(Paragraph("一、软件概述", H1))
    s.append(
        Paragraph(
            "《蛇行重铸》是一款竖屏休闲游戏，题材取自经典的贪吃蛇玩法。软件将传统“吃食物、变长、别撞死”"
            "的单线规则，改写为一套带节奏感与风险回报判断的现代小游戏：蛇身以霓虹光带呈现并平滑移动，"
            "进食会加速、连击会翻倍、限时金果提供高风险高收益的选择，穿墙开关则让场地边界从“死线”变成“通道”。"
            "单局时长约一至三分钟，适配碎片时间游玩。",
            BODY,
        )
    )
    s.append(
        Paragraph(
            "软件不依赖网络，不采集任何个人信息，全部成绩保存在设备本地。同一套核心逻辑同时输出两种形态："
            "面向浏览器的网页版，以及面向抖音小游戏运行时的竖屏版。两者共享蛇的移动、进食、连击、金果、"
            "障碍与判定逻辑，仅在网格尺寸、渲染尺寸与输入方式上存在差异。",
            BODY,
        )
    )
    s.append(Paragraph("主要特点", H2))
    for t in [
        "① 位置插值渲染：逻辑按格推进，画面按帧插值，蛇的移动连贯不跳格。",
        "② 转向指令队列：最多缓存两次转向，快速连按不丢键、不会因反向输入立刻自撞。",
        "③ 三重得分机制：基础进食、限时金果（五倍分）、连击倍率（二至五倍）叠加结算。",
        "④ 四档难度与障碍：困难、地狱档在场地固定生成四处障碍，考验路线规划。",
        "⑤ 穿墙模式：可选开关，撞到边界从对侧穿出，把边界风险转化为路线资源。",
        "⑥ 全 Canvas 界面：小游戏端无 DOM，菜单、暂停、结算、排行榜全部由画布自绘。",
        "⑦ 本地排行榜：记录前十名的分数、难度与日期，随时回看。",
    ]:
        s.append(Paragraph(t, BODY))

    # 二
    s.append(Paragraph("二、运行环境与安装", H1))
    s.append(Paragraph("2.1 网页版运行环境", H2))
    s.append(
        Paragraph(
            "支持 HTML5 Canvas 2D 与 WebAudio 的主流浏览器均可运行，包括桌面端与移动端浏览器。"
            "推荐使用最新版 Chrome、Edge、Safari 或 Firefox。网页版通过静态站点托管，"
            "直接访问页面即可游玩，无需安装、无需注册。",
            BODY,
        )
    )
    s.append(Paragraph("2.2 小游戏版运行环境", H2))
    s.append(
        Paragraph(
            "运行于抖音小游戏运行时（宿主提供 tt 全局对象）。依赖的宿主能力包括：创建画布、"
            "获取系统信息（窗口宽高与像素比）、本地键值存储、触摸事件、短震动，"
            "音效所需的 WebAudio 为可选能力，缺失时自动静音降级。软件在竖屏下工作，"
            "屏幕尺寸与像素比自适应，画布按设备像素比初始化以保证清晰度。",
            BODY,
        )
    )
    s.append(Paragraph("2.3 安装与启动", H2))
    s.append(
        Paragraph(
            "网页版：部署静态文件后访问入口页面，加载完成即进入主菜单。"
            "小游戏版：由开发者工具导入工程目录，编译产物为单文件脚本，"
            "在宿主中启动后直接进入主菜单，无任何初始化向导与权限申请。",
            BODY,
        )
    )

    # 三
    s.append(Paragraph("三、功能模块划分", H1))
    s.append(
        Paragraph(
            "软件按“逻辑、渲染、输入、界面、存储、音效”六个部分解耦，核心逻辑不依赖画布与浏览器对象，"
            "因此可脱离界面做确定性单元测试。模块与职责如下表。",
            BODY,
        )
    )
    s.append(
        table(
            [
                ["模块", "文件", "职责"],
                ["核心玩法", "src/game.ts", "蛇身与方向、食物与金果生成、障碍生成、移动推进、碰撞判定、计分与连击、难度参数"],
                ["渲染", "src/renderer.ts", "网格背景、蛇身渐变与发光、食物与金果、粒子与拖尾、屏幕震动与闪屏、尺寸自适应"],
                ["网页界面", "src/main.ts", "状态机（菜单/游戏中/暂停/结算/排行榜）、键盘与滑动输入、HUD、按钮与界面切换"],
                ["小游戏界面", "douyin/src/main.ts", "全 Canvas 自绘菜单、难度与开关、暂停、结算、排行榜、触摸滑动转向与点按"],
                ["运行时封装", "douyin/src/platform.ts", "屏幕尺寸、本地存储读写、震动、音效（WebAudio 不可用时静默降级）"],
                ["存储", "src/storage.ts", "排行榜前十名、玩家设置、静音状态读写"],
                ["音效", "src/audio.ts", "WebAudio 实时合成进食、金果、死亡、按钮、开始音效"],
            ],
            [70, 105, 230],
        )
    )
    s.append(Spacer(1, 8))
    s.append(
        Paragraph(
            "核心推进函数只接收时间戳，返回本步发生的事件（是否进食、加成多少分、是否触发金果、是否死亡及原因），"
            "界面层据此播放特效与音效，渲染层只读取当前状态做插值绘制。",
            BODY,
        )
    )

    # 四
    s.append(Paragraph("四、界面结构与操作说明", H1))
    s.append(Paragraph("4.1 界面结构", H2))
    s.append(
        Paragraph(
            "小游戏版自上而下分为三段：顶部信息条显示当前分数、最高分与连击倍率；"
            "中部为棋盘区，网格随屏幕宽度自适应，四周留白用于呼吸感与触控缓冲；"
            "底部为操作区与状态提示。各功能界面以卡片形式覆盖在棋盘之上，"
            "卡片背景半透明深色、描边为青色细线，与霓虹风格统一。",
            BODY,
        )
    )
    s.append(
        Paragraph(
            "主菜单卡片包含：软件名与一句玩法提示、四档难度选择（简单/普通/困难/地狱，选中项高亮）、"
            "穿墙模式开关、音效开关、排行榜入口，以及主按钮“开始游戏”。"
            "游戏中仅保留一枚暂停按钮，避免遮挡棋盘；暂停卡片提供“继续游戏”“重新开始”“返回菜单”。"
            "结算卡片显示本局分数、最高连击与蛇身长度，提供“保存成绩”“再来一局”“返回菜单”。"
            "排行榜卡片列出本地前十名（界面展示前八行），含序号、分数与难度标签。",
            BODY,
        )
    )
    s.append(Paragraph("4.2 操作方式", H2))
    s.append(
        table(
            [
                ["操作", "网页版", "小游戏版"],
                ["转向", "W A S D 或方向键", "在棋盘上滑动，滑动方向即为转向方向"],
                ["暂停 / 继续", "空格键，或界面暂停按钮", "点按棋盘右上角暂停按钮"],
                ["重新开始", "R 键，或结算页按钮", "结算页“再来一局”按钮"],
                ["静音", "M 键，或界面音效按钮", "主菜单“音效”开关"],
                ["返回菜单", "Esc 键", "暂停页 / 结算页“返回菜单”"],
                ["移动端转向", "在画面上滑动", "同左"],
            ],
            [80, 150, 175],
        )
    )
    s.append(Spacer(1, 6))
    s.append(
        Paragraph(
            "滑动识别规则：手指按下到抬起的位移超过阈值且方向明确时判为转向，并取位移较大的轴向；"
            "位移很小且停留时间短则判为点按，用于触发按钮。一次滑动只产生一次转向，"
            "连续快速滑动会依次进入转向队列，最多缓存两次。",
            BODY,
        )
    )
    s.append(Paragraph("4.3 各界面元素说明", H2))
    s.append(
        table(
            [
                ["界面", "元素", "说明"],
                ["主菜单", "软件名与玩法提示", "标题固定，提示行概括核心玩法：滑动转向、连击加分、竖屏挑战"],
                ["主菜单", "难度四枚选择按钮", "简单 / 普通 / 困难 / 地狱，选中项描边高亮并记入设置"],
                ["主菜单", "穿墙模式开关", "显示当前开或关，点按切换，状态持久化"],
                ["主菜单", "音效开关", "显示当前开或关，关闭后所有合成音效静音"],
                ["主菜单", "排行榜入口", "打开本地排行榜卡片"],
                ["主菜单", "开始游戏", "主按钮，点击进入新的一局并重置计时与分数"],
                ["游戏中", "顶部信息条", "分数、历史最高分、当前连击倍率三栏，连击时倍率颜色加亮"],
                ["游戏中", "棋盘与蛇身", "蛇身由头到尾渐变发光，食物为暖色圆点，金果为带环形倒计时的亮黄圆点"],
                ["游戏中", "暂停按钮", "位于棋盘右上角，点按进入暂停"],
                ["暂停", "继续游戏", "关闭暂停卡片，恢复计时"],
                ["暂停", "重新开始", "以当前难度与开关设置重开一局"],
                ["暂停", "返回菜单", "放弃本局，回到主菜单"],
                ["结算", "分数 / 最高连击 / 长度", "三栏数据，数值以青色高亮显示"],
                ["结算", "保存成绩", "写入本地排行榜后按钮转为“已保存”，防止重复写入"],
                ["结算", "再来一局 / 返回菜单", "分别重开或回到主菜单"],
                ["排行榜", "记录行", "序号、分数、难度标签，按分数降序展示前十名"],
            ],
            [60, 105, 240],
        )
    )
    s.append(Paragraph("4.4 交互反馈", H2))
    s.append(
        Paragraph(
            "进食时蛇头位置爆出粒子、飘出加分数字；吃到金果额外触发环形冲击与屏幕轻微震动；"
            "连击提升时顶部倍率数字放大闪动；死亡时触发爆炸粒子、屏幕震动与红色闪屏，"
            "短暂停顿后进入结算。小游戏端在宿主支持时同步短震动，用于强化进食与死亡的手感。"
            "所有反馈只读取核心逻辑返回的事件，不反向影响判定，保证玩法结果稳定可复现。",
            BODY,
        )
    )

    # 五
    s.append(Paragraph("五、游戏规则与计分方式", H1))
    s.append(Paragraph("5.1 基础规则", H2))
    s.append(
        Paragraph(
            "蛇在网格中持续前进，玩家通过转向改变前进方向。吃到食物后蛇身变长一节、分数增加，"
            "整体速度按比例提升，最快达到基础速度的六成，形成“越吃越紧张”的节奏。"
            "蛇头撞到边界（未开启穿墙时）、撞到障碍、或咬到自己身体，本局结束。",
            BODY,
        )
    )
    s.append(Paragraph("5.2 难度参数", H2))
    s.append(
        table(
            [
                ["难度", "基础速度（格/秒）", "障碍", "适用场景"],
                ["简单", "6.7", "无", "首次上手，熟悉转向与节奏"],
                ["普通", "9.5", "无", "默认档位，常规挑战"],
                ["困难", "12.8", "4 处 2×2 障碍", "需要预判路线"],
                ["地狱", "18.2", "4 处 2×2 障碍", "极限反应"],
            ],
            [70, 115, 110, 140],
        )
    )
    s.append(Paragraph("5.3 金果机制", H2))
    s.append(
        Paragraph(
            "每吃满五个普通食物，场地中出现一颗金果，存活时间七秒，蛇头外圈以环形进度条显示剩余时间。"
            "吃到金果得五倍于普通食物的分数，并一次增长两节蛇身。金果超时消失，不影响连击计数，"
            "但会错过本轮的额外收益，形成主动取舍。",
            BODY,
        )
    )
    s.append(Paragraph("5.4 连击机制", H2))
    s.append(
        Paragraph(
            "两次进食间隔不超过 3.5 秒即视为连续进食，连击倍率从 2 倍起逐级累加，最高 5 倍；"
            "超过 3.5 秒未进食则倍率归零。分数按当前倍率结算，界面顶部显示当前倍率，"
            "结算页显示本局最高连击。",
            BODY,
        )
    )
    s.append(Paragraph("5.5 穿墙模式", H2))
    s.append(
        Paragraph(
            "开启后，蛇头越过边界会从对侧同位置穿出，边界不再是致死条件；关闭时撞边界立即结束。"
            "穿墙不改变障碍判定，障碍仍在原位置阻挡通行。该开关在菜单中切换，设置随本地存档保留。",
            BODY,
        )
    )
    s.append(Paragraph("5.6 计分与结算", H2))
    s.append(
        Paragraph(
            "普通食物按基础分结算，金果按五倍结算，两者都乘以当前连击倍率后累加进本局分数。"
            "结算页展示本局分数、最高连击倍率与蛇身长度，玩家可选择保存成绩进入本地排行榜，"
            "保存后按钮变为已保存状态，避免重复写入。",
            BODY,
        )
    )
    s.append(Paragraph("5.7 生成与边界规则", H2))
    s.append(
        Paragraph(
            "新食物只在空白格上生成，生成前检查该格不与蛇身、障碍重叠；场地中同时只存在一个普通食物，"
            "吃到后立即生成下一个。金果同样只落在空白格，且同一时刻最多一颗，吃到或超时后清除，"
            "下一次吃满五个食物时重新出现。障碍位置在开局时按固定偏移生成四处 2×2 方块，"
            "四角分布，保证每局路线规划一致、可比。蛇的初始长度为三节，朝向为水平方向，"
            "开局即按当前难度的基础速度前进，不设倒计时等待。",
            BODY,
        )
    )

    # 六
    s.append(Paragraph("六、音效说明", H1))
    s.append(
        Paragraph(
            "音效由 WebAudio 实时合成，不使用外部音频文件，因此工程体积小、加载零延迟。"
            "进食为短促上扬的方波音，金果为三段递进的三角波，死亡为下滑锯齿波叠加低鸣，"
            "按钮为极短正弦音，开局为两段提示音。主菜单提供音效开关，关闭后所有播放直接返回，"
            "宿主未提供 WebAudio 能力时自动进入静默状态且不影响游戏进行。",
            BODY,
        )
    )
    s.append(
        table(
            [
                ["事件", "波形与时长", "用途"],
                ["进食", "方波 520→780Hz，约 0.09 秒上升滑音", "每次吃到普通食物"],
                ["金果", "三角波 880 / 1180 / 1560Hz 三段递进，约 0.22 秒", "吃到限时金果"],
                ["死亡", "锯齿波 260→60Hz 叠加方波低鸣，约 0.5 秒", "撞墙、撞障碍、咬到自己"],
                ["按钮", "正弦 420Hz，0.05 秒", "菜单点按反馈"],
                ["开局", "三角波 440 / 660Hz 两段，约 0.2 秒", "进入新的一局"],
            ],
            [60, 190, 155],
        )
    )

    # 七
    s.append(Paragraph("七、数据存储与排行榜", H1))
    s.append(
        Paragraph(
            "软件仅使用设备本地键值存储，不发起任何网络请求。存储内容包括：排行榜记录（分数、难度、日期，"
            "按分数降序保留前十）、当前难度、穿墙与音效设置。读取时对数据结构做容错校验，"
            "字段缺失或类型不符时回落到默认值；写入失败时仅本次会话有效，不阻断游戏。",
            BODY,
        )
    )
    s.append(
        table(
            [
                ["存储项", "键名", "内容"],
                ["排行榜", "snakeReforged.v1.scores", "分数记录数组：玩家名、分数、难度、是否穿墙、时间戳，按分数降序保留十条"],
                ["玩家档案", "snakeReforged.v1.profile", "玩家名、累计局数、历史最高分"],
                ["设置", "snakeReforged.v1.settings", "当前难度、穿墙开关、静音开关"],
                ["小游戏存档", "snakeReforged.douyin.v1", "小游戏端合并后的单一存档：最高分、局数、难度、穿墙、静音、分数列表"],
            ],
            [70, 158, 177],
        )
    )
    s.append(Spacer(1, 6))
    s.append(
        Paragraph(
            "排行榜排序规则：按分数降序排列，分数相同时按时间先后排列（先达成者在前），"
            "仅保留前十名，超出部分在写入时直接截断。记录同时保存达成时的难度与是否开启穿墙，"
            "便于玩家判断成绩的含金量。",
            BODY,
        )
    )

    # 八
    s.append(Paragraph("八、异常处理与降级策略", H1))
    s.append(
        Paragraph(
            "软件对宿主能力缺失做了逐项降级：无法获取屏幕信息时使用 375×667 的兜底尺寸；"
            "无法创建 WebAudio 上下文时静默运行；震动接口不存在或调用失败时忽略该效果；"
            "画布 2D 上下文创建失败时给出明确错误而非黑屏。渲染层在缺少 DOM 的环境下"
            "退回按画布像素尺寸绘制，避免访问浏览器专有对象。",
            BODY,
        )
    )

    # 九
    s.append(Paragraph("九、版本与维护说明", H1))
    s.append(
        Paragraph(
            "本说明书对应 V1.0 版本。软件采用单一代码库双端输出的结构：核心逻辑与渲染层共享，"
            "两端各自维护界面与输入层，后续调整玩法只需修改核心逻辑并在两端同步验证。"
            "构建流程包含类型检查、核心逻辑单元测试（覆盖移动、进食、连击、金果与三种死亡判定）"
            "以及小游戏产物在无浏览器环境下的冒烟验证，用于在提交新版本前拦住回归问题。",
            BODY,
        )
    )
    # 十
    s.append(Paragraph("十、常见问题", H1))
    faq = [
        (
            "转向按了没反应？",
            "转向指令最多缓存两次，第三次输入会被丢弃；同时不允许立刻反向（例如正在向左时按向右），"
            "这类输入会被忽略以避免自撞。手速过快时请留意蛇头已到达的格子。",
        ),
        (
            "为什么越玩越快？",
            "每吃到一个食物，整体推进间隔按比例缩短，最快达到基础速度的六成，"
            "即实际速度约为初始的 1.67 倍，之后不再变快。",
        ),
        (
            "金果消失了还会再出现吗？",
            "会。金果存活七秒，超时消失后不影响计数，吃满下一个五个食物时重新出现；"
            "同时最多只存在一颗金果。",
        ),
        (
            "连击断了分数会扣吗？",
            "不会。连击只在统计下一次进食的倍率时生效，超过 3.5 秒未进食倍率归零，已获得的分数保留。",
        ),
        (
            "开了穿墙还会被障碍挡住吗？",
            "会。穿墙只作用于场地边界，障碍仍然占据格子，撞上去同样结束本局。",
        ),
        (
            "成绩保存在哪里？换设备会丢吗？",
            "成绩只写入设备本地存储，不上传服务器。卸载、清理缓存或更换设备后记录会丢失。",
        ),
        (
            "有广告或内购吗？",
            "V1.0 版本未接入任何广告、内购或登录功能，打开即玩，无网络请求。",
        ),
        (
            "为什么没有声音？",
            "依次检查菜单里的音效开关、设备是否处于静音或静音开关开启状态；"
            "若宿主未提供 WebAudio 能力，游戏会自动静默运行，属预期行为。",
        ),
    ]
    for q, a in faq:
        s.append(Paragraph(f"问：{q}", ParagraphStyle("q", fontName="SimHei", fontSize=10, leading=18, spaceBefore=4)))
        s.append(Paragraph(f"答：{a}", BODY))

    # 十一
    s.append(Paragraph("十一、参数与验证清单", H1))
    s.append(Paragraph("11.1 关键参数", H2))
    s.append(
        table(
            [
                ["参数", "取值", "说明"],
                ["网格尺寸", "网页 40×20 格；小游戏 20×30 格", "网页横屏、小游戏竖屏，格子按屏幕自适应"],
                ["难度推进间隔", "150 / 105 / 78 / 55 毫秒", "对应简单 / 普通 / 困难 / 地狱"],
                ["食物基础分", "1 / 2 / 3 / 4 分", "随难度递增，乘以连击倍率后结算"],
                ["金果分数倍率", "5 倍", "另加长两节蛇身"],
                ["金果存活时间", "7 秒", "环形进度条可视化"],
                ["金果出现条件", "每吃满 5 个食物", "同一时刻最多一颗"],
                ["连击窗口", "3.5 秒", "窗口内连续进食才累计倍率"],
                ["连击倍率上限", "5 倍", "从 2 倍起逐级累加"],
                ["初始蛇身长度", "3 节", "开局即前进，无倒计时"],
                ["障碍数量", "4 处 2×2", "仅困难与地狱档，位置固定"],
                ["加速下限", "基础速度的 60%", "推进间隔不低于 45 毫秒"],
                ["排行榜容量", "10 条", "分数降序，同分按时间先后"],
            ],
            [95, 145, 165],
        )
    )
    s.append(Paragraph("11.2 验证清单", H2))
    s.append(
        Paragraph(
            "核心逻辑以单元测试方式验证，覆盖以下场景：按方向推进一格、吃到食物后蛇身增长与分数增加、"
            "连击窗口内的倍率累加与超时归零、金果的生成条件与超时消失、"
            "撞墙 / 撞障碍 / 咬到自己三种死亡判定、开启穿墙后越界从对侧出现、"
            "转向队列的缓存上限与反向输入拦截。",
            BODY,
        )
    )
    s.append(
        Paragraph(
            "小游戏产物额外做无浏览器环境下的冒烟验证：在没有 window 与 document 的运行时中加载构建产物，"
            "以桩件模拟宿主能力，依次验证启动并绘制主菜单、点按开始进入游戏、滑动转向不抛错、"
            "切后台自动暂停、画布按设备像素比初始化。该验证已接入持续集成，"
            "每次提交都会执行构建、单元测试与冒烟三项检查。",
            BODY,
        )
    )

    s.append(Spacer(1, 10))
    s.append(Paragraph("（全文完）", CAPTION))
    return s


def build_manual_pdf() -> tuple[str, int]:
    path = os.path.join(OUT, f"{SOFTWARE}{VERSION}-软件说明书.pdf")

    def decorate(c: canvas.Canvas, doc) -> None:
        c.setFont("SimSun", 8.5)
        c.drawString(LEFT, PAGE_H - 34, f"{SOFTWARE} {VERSION}　软件说明书")
        c.drawRightString(PAGE_W - RIGHT, PAGE_H - 34, f"第 {doc.page} 页")
        c.setStrokeColor(colors.HexColor("#9aa4b2"))
        c.setLineWidth(0.5)
        c.line(LEFT, PAGE_H - 40, PAGE_W - RIGHT, PAGE_H - 40)

    doc = SimpleDocTemplate(
        path,
        pagesize=A4,
        leftMargin=LEFT,
        rightMargin=RIGHT,
        topMargin=TOP,
        bottomMargin=BOTTOM,
        title=f"{SOFTWARE}{VERSION} 软件说明书",
        author="张曦尧",
    )
    doc.build(manual_story(), onFirstPage=decorate, onLaterPages=decorate)

    page_count = 0
    try:
        import pymupdf

        with pymupdf.open(path) as d:
            page_count = d.page_count
    except Exception:  # noqa: BLE001
        page_count = -1
    return path, page_count


def main() -> int:
    os.makedirs(OUT, exist_ok=True)
    src_path, src_pages = build_source_pdf()
    man_path, man_pages = build_manual_pdf()
    print(f"源代码 PDF：{src_path}  共 {src_pages} 页")
    print(f"说明书 PDF：{man_path}  共 {man_pages} 页")
    print(f"文件大小：{os.path.getsize(src_path) // 1024} KB / {os.path.getsize(man_path) // 1024} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())

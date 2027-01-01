// 播放器版本历史。
// 版本号依次表示：大型重构与更改 . 小型重构与更改 . 功能添加 . 问题修复。
// 左侧位变化时，右侧位重新计数；更新播放器时请在最上方追加记录。
window.PLAYER_HISTORY = [
    {
        "version": "2.2.1.0",
        "date": "2027-01-01",
        "category": "新增功能",
        "changes": [
            "右键菜单新增“快捷键说明”和“更新历史”",
            "原先位于播放器下方的快捷键提示移入快捷键说明面板"
        ]
    },
    {
        "version": "2.2.0.0",
        "date": "2027-01-01",
        "category": "小型重构",
        "changes": [
            "MSE 依赖改为从外部 npm 镜像动态加载，移除仓库中的库副本与许可证文本"
        ]
    },
    {
        "version": "2.1.0.0",
        "date": "2027-01-01",
        "category": "小型重构",
        "changes": [
            "全部视频改用 MSE 流式加载，不再依赖原生 video 直链拉流"
        ]
    },
    {
        "version": "2.0.11.2",
        "date": "2027-01-01",
        "category": "问题修复",
        "changes": [
            "修复已缓冲时长显示，按连续缓冲区间计算并提升到 0.1 秒精度"
        ]
    },
    {
        "version": "2.0.11.1",
        "date": "2027-01-01",
        "category": "问题修复",
        "changes": [
            "修复抖音直链在跨域跳转时出现的网络错误"
        ]
    },
    {
        "version": "2.0.11.0",
        "date": "2027-01-01",
        "category": "新增功能",
        "changes": [
            "新增新版 BugPk 抖音解析，并支持直连 CDN"
        ]
    },
    {
        "version": "2.0.10.1",
        "date": "2027-01-01",
        "category": "问题修复",
        "changes": [
            "修复切换清晰度后仍显示旧缓冲进度的问题"
        ]
    },
    {
        "version": "2.0.10.0",
        "date": "2026-12-27",
        "category": "新增功能",
        "changes": [
            "新增全站亮暗主题背景，播放器页面同步接入"
        ]
    },
    {
        "version": "2.0.9.0",
        "date": "2026-12-27",
        "category": "新增功能",
        "changes": [
            "来源切换的等待提示延长至 10 秒"
        ]
    },
    {
        "version": "2.0.8.0",
        "date": "2026-12-27",
        "category": "新增功能",
        "changes": [
            "新增 Bilibili 浏览器直连解析"
        ]
    },
    {
        "version": "2.0.7.0",
        "date": "2026-12-27",
        "category": "新增功能",
        "changes": [
            "恢复 Bilibili 来源，并改由 BugPk API 获取"
        ]
    },
    {
        "version": "2.0.6.2",
        "date": "2026-12-26",
        "category": "问题修复",
        "changes": [
            "修复进度条填充效果，移除原生进度条并改用 transform 绘制"
        ]
    },
    {
        "version": "2.0.6.1",
        "date": "2026-12-26",
        "category": "问题修复",
        "changes": [
            "修复自定义进度条滑块跳变，实现亚像素平滑"
        ]
    },
    {
        "version": "2.0.6.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "新增平滑进度条与前方缓冲秒数显示"
        ]
    },
    {
        "version": "2.0.5.3",
        "date": "2026-12-26",
        "category": "问题修复",
        "changes": [
            "修复抖音视频代理缺少 Range 支持的问题"
        ]
    },
    {
        "version": "2.0.5.2",
        "date": "2026-12-26",
        "category": "问题修复",
        "changes": [
            "修复首播前的数据预加载，仅加载必要的元数据"
        ]
    },
    {
        "version": "2.0.5.1",
        "date": "2026-12-26",
        "category": "问题修复",
        "changes": [
            "修复超时提示会打断加载的问题，并让提示自动消失"
        ]
    },
    {
        "version": "2.0.5.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "清晰度标签支持显示帧率，上线单外链视频 3（1080P60）"
        ]
    },
    {
        "version": "2.0.4.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "GitHub Pages 页面新增复用 Cloudflare 解析接口"
        ]
    },
    {
        "version": "2.0.3.2",
        "date": "2026-12-26",
        "category": "问题修复",
        "changes": [
            "修复直连源域名显示，改为真实 CDN 域名"
        ]
    },
    {
        "version": "2.0.3.1",
        "date": "2026-12-26",
        "category": "问题修复",
        "changes": [
            "修复直连源码率探测，改用镜像地址"
        ]
    },
    {
        "version": "2.0.3.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "新增 144P 清晰度，并改善错误状态下的操作"
        ]
    },
    {
        "version": "2.0.2.2",
        "date": "2026-12-26",
        "category": "问题修复",
        "changes": [
            "修复缓冲时控制条自动隐藏的问题"
        ]
    },
    {
        "version": "2.0.2.1",
        "date": "2026-12-26",
        "category": "问题修复",
        "changes": [
            "修复加载层的显示层级与回退计时"
        ]
    },
    {
        "version": "2.0.2.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "新增直连超时后的手动来源切换提示"
        ]
    },
    {
        "version": "2.0.1.1",
        "date": "2026-12-26",
        "category": "问题修复",
        "changes": [
            "修复来源显示并补齐抖音详情参数"
        ]
    },
    {
        "version": "2.0.1.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "增加播放错误码与来源提示"
        ]
    },
    {
        "version": "2.0.0.2",
        "date": "2026-12-26",
        "category": "问题修复",
        "changes": [
            "修复 GitHub 直连源加载，改用 Release 同源代理"
        ]
    },
    {
        "version": "2.0.0.1",
        "date": "2026-12-26",
        "category": "问题修复",
        "changes": [
            "修复 GitHub 直连源的资源地址，改用 GitHub raw"
        ]
    },
    {
        "version": "2.0.0.0",
        "date": "2026-12-26",
        "category": "大型重构",
        "changes": [
            "新版播放器：重构页面结构、脚本和样式"
        ]
    },
    {
        "version": "1.1.3.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "新增视频外链支持，接入 Bilibili 与抖音解析接口"
        ]
    },
    {
        "version": "1.1.2.1",
        "date": "2026-12-26",
        "category": "问题修复",
        "changes": [
            "完善循环播放开关并保存设置"
        ]
    },
    {
        "version": "1.1.2.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "增加循环播放和其他播放设置"
        ]
    },
    {
        "version": "1.1.1.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "视频代理支持 HTTP Range 206 分片请求"
        ]
    },
    {
        "version": "1.1.0.0",
        "date": "2026-12-26",
        "category": "小型重构",
        "changes": [
            "调整设置菜单与自动播放选项"
        ]
    },
    {
        "version": "1.0.9.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "支持读取元数据位于文件末尾的视频"
        ]
    },
    {
        "version": "1.0.8.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "新增 MP4 码率检测，可显示视频与音频码率"
        ]
    },
    {
        "version": "1.0.7.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "新增自动播放偏好，并显示音视频码率"
        ]
    },
    {
        "version": "1.0.6.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "添加播放设置菜单"
        ]
    },
    {
        "version": "1.0.5.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "添加右键菜单与统计面板"
        ]
    },
    {
        "version": "1.0.4.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "支持以 /video/编号 路径访问视频"
        ]
    },
    {
        "version": "1.0.3.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "显示缓冲进度和视频统计信息"
        ]
    },
    {
        "version": "1.0.2.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "支持从地址片段（#video=编号）读取视频编号"
        ]
    },
    {
        "version": "1.0.1.0",
        "date": "2026-12-26",
        "category": "新增功能",
        "changes": [
            "添加通用播放页面，按视频编号加载对应内容"
        ]
    },
    {
        "version": "1.0.0.0",
        "date": "2026-12-26",
        "category": "初始版本",
        "changes": [
            "添加视频播放器"
        ]
    }
];

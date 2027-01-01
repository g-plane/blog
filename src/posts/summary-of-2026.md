---
title: 总结 2026
date: 2026-12-31 12:22:30
tags:
  - 年终总结
---

## Coding

2026 年是我 GitHub 账号注册的 10 周年，也是我学习 Web 前端的 10 周年。

本年在 GitHub 上有超过 1200 次 contributions，完整时间线可前往 [我的 GitHub 个人资料页](https://github.com/g-plane?tab=overview&from=2026-12-01&to=2026-12-31) 查看。

### WebAssembly Language Tools

这一年里我给 WebAssembly Language Tools 做了很多性能优化：

- 重写了语法树实现：由原来的使用 [rowan](https://github.com/rust-analyzer/rowan) 改为自研的红绿树实现，并新增了 amber tree 这一概念，具体可以阅读[《理解 rowan，成为 rowan，超越 rowan》](./diy-rowan.md) 这篇文章；
- 优化了 formatter 的性能，可达 3 倍的性能提升，具体可以阅读[《wat formatter 性能优化》](./improve-wat-formatter-perf.md) 这篇文章；
- 再次优化了 parser 的性能，部分场景下吞吐量可达 400 MiB/s，详细优化结果可见于 [v0.12.0 release note](https://github.com/g-plane/wasm-language-tools/releases/tag/v0.12.0)；
- 显著减少了内存占用，降低了约 60%，详细优化结果同样可见于 [v0.12.0 release note](https://github.com/g-plane/wasm-language-tools/releases/tag/v0.12.0)。（毕竟现在 DRAM 很贵啊）
  - 在 parser 里复用提前创建好绿树节点，避免为频繁出现的、同样的短文本（如指令名、缩进空白）反复分配内存；
  - 用巧妙的数据结构来记录符号表中「声明与使用」的关联关系，取代之前简单但低效的 HashMap：[GitHub PR](https://github.com/g-plane/wasm-language-tools/pull/46)。

我还做了 [与竞品的性能对比](https://github.com/g-plane/wasm-language-tools/discussions/60)。除了性能优化，还带来了体验细节上的优化：

- range formatting 的处理范围变得更精确，同时支持 LSP 3.18 新增的多 range 格式化；
- 重命名 identifier 时不再拒绝包含无效 identifier 字符的输入，改为用引号包起来；

我还自己实现了行列号与偏移位置的分析计算功能，取代原来使用的 [line-index](https://crates.io/crates/line-index) 库。我自己的实现与 line-index 库有不同之处：

- 在 x86_64 平台上使用 AVX2 而不是 SSE2，如果运行环境不支持 AVX2 就回退到标量计算；（这次可算是亲身体验了手写 x86_64 和 aarch64 的 SIMD 指令，以前我总是认为手写 SIMD 复杂而难写难用所以抗拒它，但现在在 LLM 的帮助下实际使用起来感觉比想像中的简单）
- aarch64 里的 NEON，换行符搜索统计逻辑和指令调用都与 line-index 有些不同：我不使用 vreinterpret 模拟 x86 的 movemask 指令，而是先用 vmaxvq 快速检查一遍是否存在 `byte == b'\n'` 的通道（SIMD lane），如果有就使用 vandq 和 `[1,2,4,8,16,32,64,128,1,...,128]`（由两次 1 到 128 组成共 16 个元素的数组）作逻辑与，然后分别对高、低两个 8 通道各用 vaddv 横向加和得出掩码，没有的话就能避免执行 vandq、vaddv 这些指令；
- x86_64 里判断某个 bytes chunk 是不是全为 ASCII 字符时，line-index 的做法是与 `0` 作 cmplt（比较是否小于 0）然后对对比结果调用 movemask 指令；我的做法是直接对该 bytes chunk 执行 movemask 指令，因为一方面 movemask 指令做的事其实就是取每个通道中的值的最高位（Most Significant Bit，即 MSB），另一方面非 ASCII 字符的最高位必然为 1，这样如果有非 ASCII 字符那么 movemask 后结果就一定不为 0；（AI 提的建议）
- 针对整份源代码全为 ASCII 字符时的 fast path 优化：用一个 Vec 记录源代码中有哪些非 ASCII 字符，通过 `non_ascii_chars.is_empty()` 就能快速判断出是不是全为 ASCII 字符，如果是，进行行列号与偏移位置的互相转换就只是简单的算术计算，比 line-index 高效；
- 对于存在非 ASCII 字符，内存表现也优于 line-index：line-index 是用一个 key 为行号、value 为 `Box<[WideChar]>` 的 map 来记录；我只用一个 `Vec<NonAsciiChar>`（`NonAsciiChar` 包含 `offset`、`utf8_len`、`utf16_len` 3 个字段）；（用 Vec 而不用 boxed slice 是有原因的，后面解释）
- 修复了 line-index 中在将行列号转换为偏移位置时无脑地将行的起始位置加上列号的 bug，因为理论上列号可以超出该行的实际长度，导致计算出来的偏移值实际位于下一行，对于这种情况我的处理是返回 `None` 表示无效；
- 支持可变操作：line-index 一旦分析好文件的换行与非 ASCII 字符信息后，整个 `LineIndex` 实例是不可被修改、更新的，如果文件内容有变化时（用户在编辑器中修改代码）就只能重新执行完整的分析流程；我这边则可以根据 LSP client 发送过来的文本变动，只对变动的部分进行分析，并且相应地修改位于变动部分之后的行起始位置与非 ASCII 字符位置，因为要修改原来的数据，所以这里需要用 Vec 而不是 boxed slice。（具体实现可见 [GitHub PR](https://github.com/g-plane/wasm-language-tools/pull/58)）

顺便一提，今年所有的博客文章都与 WebAssembly Language Tools 有关。

哦再提一句，因为要给代码位于 Emacs 仓库内的 Eglot 添加 WebAssembly Language Tools 支持，体验了一把用邮件给 Emacs 发 patch 的流程。

### 其它项目

其它项目如几个我写的 formatter 则是进行常规维护。年底随着 Rust 1.100 稳定了 `Allocator` trait，这些 formatter 以及底层的 [tiny_pretty](https://github.com/g-plane/tiny_pretty/pull/8) 库也在逐步迁移并支持 `Allocator` trait，以便以后使用 arena 提升性能。

[typed-query-selector](https://www.npmjs.com/package/typed-query-selector) 包的每周下载量超过了 2000 万并接近 3000 万。

11 月收到了来自 Cloudflare 为 Vite 生态系统的一次性赞助，[他们的博客也提及了这次赞助](https://blog.cloudflare.com/launching-vite-ecosystem-fund#contributions-to-ecosystem-recipients)。（麻麻我上电视啦）

今年新创建了 1 个 GitHub 仓库：

- [tree-sitter-wat](https://github.com/g-plane/tree-sitter-wat)

另外 archive 了 6 个 GitHub 仓库，它们不再被维护：

- [pazza](https://github.com/g-plane/pazza)
- [pnpm-docker](https://github.com/g-plane/pnpm-docker)
- [zsh-yarn-autocompletions](https://github.com/g-plane/zsh-yarn-autocompletions)
- [malva-playground](https://github.com/g-plane/malva-playground)
- [hexo-theme-straight](https://github.com/g-plane/hexo-theme-straight)
- [pnpm-shell-completion](https://github.com/g-plane/pnpm-shell-completion)

感谢它们伴我度过曾经的时光，以及为我或其他用户效力。

## 博客

于年底，博客由 Hexo 切换到了 [Lume](https://lume.land/)，并对主题进行了微调，代码高亮改为使用 [Shiki](https://shiki.style/)。

## ACGN

[bangumi](https://bgm.tv/anime/list/gplane/collect) 上完成了 98 条动画条目。另外注册了一个 [AniList](https://anilist.co/user/gplane/) 账号，目前作为 bangumi 的后备。

看过[《午夜的倾心旋律》](https://bgm.tv/subject/453901)漫画和[《恶女不才，请多关照 ～雏宫蝶鼠换身传～》](https://bgm.tv/subject/337906)小说，但都只看过一部分并且后来暂停。

今年听过最好听的动画歌曲是[《グロウアップショウ ～ひまわりのサーカス団～》](https://bgm.tv/subject/570583)OP——NOMELON NOLEMON 的《ユラリユレル》，动画本身也是很好的。

购买了[《美国卡车模拟》](https://store.steampowered.com/app/270880/American_Truck_Simulator/)（不含任何 DLC）；买并玩上了期待已久的 [欧卡客运 DLC](https://store.steampowered.com/app/3809270/Euro_Truck_Simulator_2_Coaches/)。

## 生活

10 月 4 日在农村过夜，那晚观测了在城市难以见到的布满星星的夜空。凑巧的是，那天有土星冲日，土星非常亮，但我并非事先知道这个天文现象。（甚至没听说过这个概念）那天晚上还看到了几次流星，也是人生中第一次亲眼看到流星。借助手机上的观星软件，我还看到了牛郎、织女等星星。

在那晚看到流星后，我在观星软件上注意到 12 月 14 日有双子座流星雨，但那几天的天气都不太好。别说流星了，星星都不怎么看到。也就只有在 12 月 15 日早上 6 点起来看到金星、木星、火星。

虽然我不是天文爱好者，但自从 10 月那次观星之后，每当在夜空中看到明亮的星星时，我都会拿出手机看看这是什么星星，也会尝试在百科上大致了解它。

---

最后也请各位在新的一年里多多关照。

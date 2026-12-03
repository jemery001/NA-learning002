#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把两份 Markdown 文档渲染为一个可浏览的单页 HTML（侧边导航 + 双文档切换）。"""
import html
import re
import os

BASE = os.path.dirname(os.path.abspath(__file__))

DOCS = [
    ("prd", "需求文档 v1.1", "01-需求文档-企业学习平台v1.1.md", "v1.0 · 待评审"),
    ("design", "方案设计 v1.2", "02-方案设计-企业学习平台v1.2.md", "v1.0 · 待评审"),
]


def inline(text):
    """行内元素：转义后处理 `code`、**bold**、*em*。"""
    # 先保护行内代码
    codes = []

    def stash(m):
        codes.append(m.group(1))
        return f"\x00CODE{len(codes)-1}\x00"

    text = re.sub(r"`([^`]+)`", stash, text)
    text = html.escape(text)
    text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"(?<![\*\w])\*(?!\s)(.+?)(?<!\s)\*(?![\*\w])", r"<em>\1</em>", text)
    # 编号/日期类短 token 禁止断行，避免表格里被拆成两行
    text = re.sub(r"(?<![\w>\-])((?:[A-Z]{2,}(?:-\d+)+)|\d{4}-\d{2}-\d{2})(?![\w\-])",
                  r'<span class="nw">\1</span>', text)
    for i, c in enumerate(codes):
        text = text.replace(f"\x00CODE{i}\x00", f"<code>{html.escape(c)}</code>")
    return text


def slug(text, used):
    s = re.sub(r"<[^>]+>", "", text)
    s = re.sub(r"[^\w\u4e00-\u9fa5]+", "-", s).strip("-").lower()
    s = s or "sec"
    base, n = s, 1
    while s in used:
        n += 1
        s = f"{base}-{n}"
    used.add(s)
    return s


def convert(md):
    lines = md.split("\n")
    out = []
    toc = []
    used = set()
    i = 0
    n = len(lines)

    def is_table_sep(s):
        s = s.strip()
        return bool(re.fullmatch(r"\|[\s:\-\|]+\|", s)) and "-" in s

    while i < n:
        line = lines[i]
        stripped = line.strip()

        # 代码块
        if stripped.startswith("```"):
            lang = stripped[3:].strip()
            i += 1
            buf = []
            while i < n and not lines[i].strip().startswith("```"):
                buf.append(lines[i])
                i += 1
            i += 1
            code = html.escape("\n".join(buf))
            cls = ' class="lang-%s"' % lang if lang else ""
            out.append(f'<pre class="code"><code{cls}>{code}</code></pre>')
            continue

        # 空行
        if not stripped:
            i += 1
            continue

        # 分隔线
        if re.fullmatch(r"-{3,}|\*{3,}", stripped):
            out.append('<hr class="rule">')
            i += 1
            continue

        # 标题
        m = re.match(r"^(#{1,4})\s+(.*)$", stripped)
        if m:
            lvl = len(m.group(1))
            txt = m.group(2).strip()
            sid = slug(txt, used)
            inner = inline(txt)
            out.append(f'<h{lvl} id="{sid}">{inner}</h{lvl}>')
            if lvl in (2, 3):
                toc.append((lvl, sid, re.sub(r"<[^>]+>", "", inner)))
            i += 1
            continue

        # 表格
        if stripped.startswith("|") and i + 1 < n and is_table_sep(lines[i + 1]):
            header = [c.strip() for c in stripped.strip("|").split("|")]
            i += 2
            rows = []
            while i < n and lines[i].strip().startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")])
                i += 1
            out.append('<div class="table-wrap"><table>')
            out.append("<thead><tr>" + "".join(f"<th>{inline(c)}</th>" for c in header) + "</tr></thead>")
            out.append("<tbody>")
            for r in rows:
                out.append("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>")
            out.append("</tbody></table></div>")
            continue

        # 引用块
        if stripped.startswith(">"):
            buf = []
            while i < n and lines[i].strip().startswith(">"):
                buf.append(lines[i].strip().lstrip(">").strip())
                i += 1
            out.append(f'<blockquote>{inline(" ".join(buf))}</blockquote>')
            continue

        # 无序列表
        if re.match(r"^[-*]\s+", stripped):
            items = []
            while i < n and re.match(r"^[-*]\s+", lines[i].strip()):
                items.append(re.sub(r"^[-*]\s+", "", lines[i].strip()))
                i += 1
            out.append("<ul>" + "".join(f"<li>{inline(x)}</li>" for x in items) + "</ul>")
            continue

        # 有序列表
        if re.match(r"^\d+\.\s+", stripped):
            items = []
            while i < n and re.match(r"^\d+\.\s+", lines[i].strip()):
                items.append(re.sub(r"^\d+\.\s+", "", lines[i].strip()))
                i += 1
            out.append("<ol>" + "".join(f"<li>{inline(x)}</li>" for x in items) + "</ol>")
            continue

        # 段落（合并连续行）
        buf = [stripped]
        i += 1
        while i < n:
            s = lines[i].strip()
            if (not s or s.startswith("#") or s.startswith("```") or s.startswith("|")
                    or s.startswith(">") or re.match(r"^[-*]\s+", s) or re.match(r"^\d+\.\s+", s)
                    or re.fullmatch(r"-{3,}", s)):
                break
            buf.append(s)
            i += 1
        out.append(f"<p>{inline(' '.join(buf))}</p>")

    return "\n".join(out), toc


CSS = """
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
  color:#1f2328;background:#ffffff;font-size:15px;line-height:1.75;-webkit-font-smoothing:antialiased}
.layout{display:flex;min-height:100vh}
/* 侧栏 */
.side{width:290px;flex:0 0 290px;background:#fafbfc;border-right:1px solid #e8eaed;
  position:sticky;top:0;height:100vh;overflow-y:auto;padding:22px 0 40px}
.brand{padding:0 22px 18px}
.brand h1{font-size:16px;margin:0 0 4px;font-weight:650;letter-spacing:.2px}
.brand .sub{font-size:12px;color:#8a9099}
.switch{display:flex;gap:8px;padding:0 18px 16px}
.switch button{flex:1;padding:9px 0;border:1px solid #dfe3e8;background:#fff;border-radius:8px;
  font-size:13.5px;color:#4a5260;cursor:pointer;font-family:inherit;transition:.15s}
.switch button:hover{border-color:#b9c2cf}
.switch button.on{background:#2563eb;border-color:#2563eb;color:#fff;font-weight:600;
  box-shadow:0 1px 3px rgba(37,99,235,.28)}
.nav-title{font-size:11px;letter-spacing:.12em;color:#9aa1ab;text-transform:uppercase;
  padding:10px 22px 6px;font-weight:600}
.toc{list-style:none;margin:0;padding:0 12px}
.toc li{margin:0}
.toc a{display:block;padding:5px 10px;font-size:13px;color:#5a626e;text-decoration:none;
  border-radius:6px;border-left:2px solid transparent;transition:.12s;line-height:1.5}
.toc a:hover{background:#eef1f5;color:#1f2328}
.toc a.active{background:#e8f0fe;color:#1a56db;font-weight:600;border-left-color:#2563eb}
.toc .l3 a{padding-left:24px;font-size:12.5px;color:#79818d}
/* 主体 */
.main{flex:1;min-width:0;display:flex;flex-direction:column}
.topbar{position:sticky;top:0;z-index:20;background:rgba(255,255,255,.9);backdrop-filter:blur(8px);
  border-bottom:1px solid #eceef1;padding:12px 48px;display:flex;align-items:center;gap:14px}
.topbar .doc-name{font-size:14px;font-weight:600}
.badge{font-size:11px;padding:2px 8px;border-radius:20px;background:#fff7e6;color:#a86400;
  border:1px solid #ffe1a8;font-weight:500}
.content{max-width:940px;padding:36px 48px 120px;width:100%}
.doc{display:none}
.doc.on{display:block}
h1{font-size:27px;line-height:1.35;margin:0 0 10px;font-weight:700;letter-spacing:-.3px}
h2{font-size:20px;margin:44px 0 14px;padding-bottom:9px;border-bottom:1px solid #eceef1;
  font-weight:650;letter-spacing:-.2px;scroll-margin-top:70px}
h3{font-size:16.5px;margin:30px 0 10px;font-weight:650;scroll-margin-top:70px}
h4{font-size:14.5px;margin:22px 0 8px;font-weight:650;color:#333b46}
p{margin:10px 0}
strong{font-weight:650;color:#11161d}
ul,ol{margin:10px 0;padding-left:24px}
li{margin:5px 0}
li>strong:first-child{color:#11161d}
code{font-family:"SFMono-Regular",Consolas,"Liberation Mono",Menlo,monospace;font-size:12.8px;
  background:#f2f4f7;color:#b4315e;padding:1.5px 5px;border-radius:4px;border:1px solid #e8ebef}
pre.code{background:#f8f9fb;border:1px solid #e8ebef;border-radius:10px;padding:16px 18px;
  overflow-x:auto;margin:14px 0;line-height:1.6}
pre.code code{background:none;border:none;padding:0;color:#2c3440;font-size:12.4px;white-space:pre}
blockquote{margin:14px 0;padding:11px 16px;background:#f6f9ff;border-left:3px solid #7ba3f0;
  border-radius:0 8px 8px 0;color:#3d4756;font-size:14px}
blockquote p{margin:0}
hr.rule{border:none;border-top:1px solid #eceef1;margin:34px 0}
.table-wrap{overflow-x:auto;margin:14px 0;border:1px solid #e8ebef;border-radius:10px}
table{border-collapse:collapse;width:100%;font-size:13.4px;background:#fff}
th{background:#f7f8fa;text-align:left;padding:10px 13px;font-weight:650;color:#39414d;
  border-bottom:1px solid #e8ebef;white-space:nowrap;font-size:13px}
td{padding:9px 13px;border-bottom:1px solid #f0f2f5;vertical-align:top;color:#3d4450}
th:first-child,td:first-child{min-width:76px;word-break:keep-all}
.nw{white-space:nowrap}
tr:last-child td{border-bottom:none}
tbody tr:hover{background:#fafbfc}
.meta{font-size:13px;color:#8a9099;margin:0 0 26px;padding-bottom:18px;border-bottom:1px solid #f0f2f5}
@media(max-width:1024px){
  .side{display:none}
  .content{padding:24px 20px 80px}
  .topbar{padding:12px 20px}
  h1{font-size:22px}
}
"""

JS = """
const btns = document.querySelectorAll('.switch button');
const docs = document.querySelectorAll('.doc');
const tocBoxes = document.querySelectorAll('.toc');
const docName = document.getElementById('docName');
const navTitle = document.getElementById('navTitle');

function activate(key){
  btns.forEach(b=>b.classList.toggle('on', b.dataset.key===key));
  docs.forEach(d=>d.classList.toggle('on', d.dataset.key===key));
  tocBoxes.forEach(t=>t.style.display = (t.dataset.key===key?'block':'none'));
  const b = [...btns].find(x=>x.dataset.key===key);
  docName.textContent = b.dataset.name;
  navTitle.textContent = b.dataset.name + ' 目录';
  window.scrollTo({top:0});
  spy();
}
btns.forEach(b=>b.onclick=()=>activate(b.dataset.key));

function spy(){
  const active = document.querySelector('.doc.on');
  if(!active) return;
  const links = [...document.querySelectorAll('.toc[data-key="'+active.dataset.key+'"] a')];
  const heads = links.map(a=>document.getElementById(a.dataset.target)).filter(Boolean);
  let cur = heads[0];
  for(const h of heads){
    if(h.getBoundingClientRect().top <= 90) cur = h; else break;
  }
  links.forEach(a=>a.classList.toggle('active', cur && a.dataset.target===cur.id));
}
window.addEventListener('scroll', spy, {passive:true});
const qs = new URLSearchParams(location.search).get('doc');
activate(qs === 'design' ? 'design' : 'prd');
if (location.hash.length > 1) {
  const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (el) setTimeout(() => el.scrollIntoView({block: 'start'}), 30);
}
"""


def build():
    parts = []
    toc_html = {}
    for key, label, fname, ver in DOCS:
        path = os.path.join(BASE, fname)
        with open(path, encoding="utf-8") as f:
            md = f.read()
        body, toc = convert(md)
        parts.append(f'<article class="doc" data-key="{key}">\n{body}\n</article>')
        lis = []
        for lvl, sid, txt in toc:
            cls = "l2" if lvl == 2 else "l3"
            lis.append(f'<li class="{cls}"><a href="#{sid}" data-target="{sid}">{html.escape(txt)}</a></li>')
        toc_html[key] = f'<ul class="toc" data-key="{key}" style="display:none">' + "".join(lis) + "</ul>"

    switch = "".join(
        f'<button data-key="{k}" data-name="{label}">{label}</button>' for k, label, _, _ in DOCS
    )
    tocs = "".join(toc_html[k] for k, _, _, _ in DOCS)

    page = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>企业学习平台 · 需求文档与方案设计</title>
<style>{CSS}</style>
</head>
<body>
<div class="layout">
  <aside class="side">
    <div class="brand">
      <h1>企业学习平台</h1>
      <div class="sub">酷学院自研替代 · 设计文档集</div>
    </div>
    <div class="switch">{switch}</div>
    <div class="nav-title" id="navTitle">目录</div>
    {tocs}
  </aside>
  <main class="main">
    <div class="topbar">
      <span class="doc-name" id="docName">需求文档 v1.1</span>
      <span class="badge">v1.2 待评审</span>
    </div>
    <div class="content">
      {''.join(parts)}
    </div>
  </main>
</div>
<script>{JS}</script>
</body>
</html>"""

    out = os.path.join(BASE, "index.html")
    with open(out, "w", encoding="utf-8") as f:
        f.write(page)
    print("written:", out, len(page), "bytes")


if __name__ == "__main__":
    build()

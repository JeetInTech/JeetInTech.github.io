"""Build script for the Journey of Life photo archive & SEO gallery.

Scans `jeet photos/` for images, auto-orients and compresses them to WebP
in `images/life/` with SEO-friendly filenames, preserves optional manual
overrides from `scripts/life_captions.json`, and updates static HTML/JSON-LD
markers in `html/life.html`, `index.html`, and `sitemap.xml`.
"""

from __future__ import annotations

import datetime as dt
import html
import json
import os
import re
from pathlib import Path
from typing import Any

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SOURCE_DIR = ROOT / "jeet photos"
OUTPUT_DIR = ROOT / "images" / "life"
CAPTIONS_FILE = ROOT / "scripts" / "life_captions.json"
MANIFEST_FILE = ROOT / "scripts" / "life_manifest.json"
LIFE_HTML = ROOT / "html" / "life.html"
INDEX_HTML = ROOT / "index.html"
SITEMAP_XML = ROOT / "sitemap.xml"

BASE_URL = "https://jeetintech.github.io"
SUPPORTED_EXTS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_DIMENSION = 1280
WEBP_QUALITY = 84

CHAPTER_META = {
    "portraits": {
        "id": "portraits",
        "num": "01",
        "label": "Portraits & Studio",
        "subtitle": "Solo portraits, studio frames, and defining headshots",
        "seo_tag": "Portrait",
    },
    "college": {
        "id": "college",
        "num": "02",
        "label": "College Life & Graduation",
        "subtitle": "Malla Reddy University campus days, convocation, and farewells",
        "seo_tag": "College Life",
    },
    "friends": {
        "id": "friends",
        "num": "03",
        "label": "Friends & Squad",
        "subtitle": "Campus crew, farewell evenings, and unscripted memories together",
        "seo_tag": "Friends",
    },
    "festivals": {
        "id": "festivals",
        "num": "04",
        "label": "Festivals & Traditions",
        "subtitle": "Durga Puja, Bijoya Dashami, melas, and festive kurtas",
        "seo_tag": "Festival",
    },
    "personal": {
        "id": "personal",
        "num": "05",
        "label": "Personal Life & Travel",
        "subtitle": "Highway journeys, Hyderabad outings, and candid everyday frames",
        "seo_tag": "Personal Moment",
    },
}

CHAPTER_ORDER = ["portraits", "college", "friends", "festivals", "personal"]


def slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug[:48].strip("-") or "moment"


def natural_key(name: str) -> list[Any]:
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", name)]


def extract_exif_datetime(img: Image.Image) -> dt.datetime | None:
    try:
        exif = img.getexif()
        raw = exif.get(36867) or exif.get(306)
        if not raw:
            return None
        return dt.datetime.strptime(str(raw).strip()[:19], "%Y:%m:%d %H:%M:%S")
    except Exception:
        return None


def infer_chapter(filename: str, exif_dt: dt.datetime | None) -> str:
    ext = Path(filename).suffix.lower()
    if exif_dt is not None:
        if exif_dt.month == 10:
            return "festivals"
        if exif_dt.month == 2:
            return "personal"
        if exif_dt.month in (4, 6):
            return "college"
    if ext in {".jpeg", ".png"}:
        return "portraits"
    return "personal"


def load_captions() -> dict[str, dict[str, Any]]:
    if CAPTIONS_FILE.exists():
        try:
            data = json.loads(CAPTIONS_FILE.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
        except Exception:
            pass
    default_template: dict[str, dict[str, Any]] = {}
    CAPTIONS_FILE.write_text(json.dumps(default_template, indent=2), encoding="utf-8")
    return default_template


def build_photos() -> list[dict[str, Any]]:
    if not SOURCE_DIR.exists():
        raise FileNotFoundError(f"Source photo directory not found: {SOURCE_DIR}")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    captions = load_captions()

    raw_records: list[dict[str, Any]] = []
    files = sorted(
        [p for p in SOURCE_DIR.iterdir() if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS],
        key=lambda p: natural_key(p.name),
    )

    for src in files:
        with Image.open(src) as img:
            exif_dt = extract_exif_datetime(img)
            oriented = ImageOps.exif_transpose(img)
            if oriented.mode not in ("RGB", "RGBA"):
                oriented = oriented.convert("RGB")
            elif oriented.mode == "RGBA":
                bg = Image.new("RGB", oriented.size, (3, 4, 7))
                bg.paste(oriented, mask=oriented.split()[3])
                oriented = bg

            w, h = oriented.size
            if max(w, h) > MAX_DIMENSION:
                oriented.thumbnail((MAX_DIMENSION, MAX_DIMENSION), Image.Resampling.LANCZOS)
            out_w, out_h = oriented.size

            override = captions.get(src.name, {})
            chapter = override.get("chapter") or infer_chapter(src.name, exif_dt)
            if chapter not in CHAPTER_META:
                chapter = "personal"

            raw_records.append(
                {
                    "source": src.name,
                    "image": oriented.copy(),
                    "width": out_w,
                    "height": out_h,
                    "exif_dt": exif_dt,
                    "chapter": chapter,
                    "override": override,
                }
            )

    chapter_rank = {cid: idx for idx, cid in enumerate(CHAPTER_ORDER)}
    raw_records.sort(
        key=lambda r: (
            chapter_rank.get(r["chapter"], 99),
            r["exif_dt"] or dt.datetime(2099, 1, 1),
            natural_key(r["source"]),
        )
    )

    # Remove stale generated files in OUTPUT_DIR before writing current set
    expected_names: set[str] = set()
    records: list[dict[str, Any]] = []

    for idx, rec in enumerate(raw_records, start=1):
        chap = CHAPTER_META[rec["chapter"]]
        ov = rec["override"]
        date_str = (
            ov.get("date")
            or (rec["exif_dt"].strftime("%b %d, %Y") if rec["exif_dt"] else "2026")
        )
        iso_date = (
            ov.get("isoDate")
            or (rec["exif_dt"].strftime("%Y-%m-%d") if rec["exif_dt"] else "2026-01-01")
        )
        title = ov.get("title") or f"{chap['seo_tag']} #{idx:02d}"
        caption = ov.get("caption") or f"Sangramjeet Ghosh — {chap['label']} ({date_str})"
        alt = (
            ov.get("alt")
            or f"Sangramjeet Ghosh — {title}, {chap['label']} ({date_str})"
        )
        out_name = f"sangramjeet-ghosh-{slugify(title)}-{idx:02d}.webp"
        expected_names.add(out_name)
        out_path = OUTPUT_DIR / out_name

        rec["image"].save(out_path, format="WEBP", quality=WEBP_QUALITY, method=6)
        rec["image"].close()
        aspect = "landscape" if rec["width"] > rec["height"] * 1.15 else (
            "square" if abs(rec["width"] - rec["height"]) <= rec["width"] * 0.12 else "portrait"
        )

        records.append(
            {
                "index": idx,
                "id": f"frame-{idx:02d}",
                "source": rec["source"],
                "filename": out_name,
                "rel_from_html": f"../images/life/{out_name}",
                "rel_from_root": f"./images/life/{out_name}",
                "url": f"{BASE_URL}/images/life/{out_name}",
                "width": rec["width"],
                "height": rec["height"],
                "size_kb": round(out_path.stat().st_size / 1024, 1),
                "aspect": aspect,
                "chapter": rec["chapter"],
                "chapter_label": chap["label"],
                "date": date_str,
                "iso_date": iso_date,
                "title": title,
                "caption": caption,
                "alt": alt,
                "featured": bool(ov.get("featured", False)),
            }
        )

    for old in OUTPUT_DIR.iterdir():
        if old.is_file() and old.name not in expected_names:
            old.unlink()

    MANIFEST_FILE.write_text(
        json.dumps(records, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    return records


def pick_featured(records: list[dict[str, Any]], limit: int = 12) -> list[dict[str, Any]]:
    explicit = [r for r in records if r["featured"]]
    if len(explicit) >= limit:
        return explicit[:limit]
    seen = {r["id"] for r in explicit}
    chosen = list(explicit)
    # Sample evenly across chapters for variety
    by_chap: dict[str, list[dict[str, Any]]] = {c: [] for c in CHAPTER_ORDER}
    for r in records:
        if r["id"] not in seen:
            by_chap[r["chapter"]].append(r)
    while len(chosen) < limit:
        progressed = False
        for c in CHAPTER_ORDER:
            if by_chap[c] and len(chosen) < limit:
                chosen.append(by_chap[c].pop(0))
                progressed = True
        if not progressed:
            break
    return chosen


def render_life_jsonld(records: list[dict[str, Any]]) -> str:
    graph_images = [
        {
            "@type": "ImageObject",
            "@id": f"{BASE_URL}/html/life.html#{r['id']}",
            "contentUrl": r["url"],
            "url": f"{BASE_URL}/html/life.html#{r['id']}",
            "name": f"Sangramjeet Ghosh — {r['title']}",
            "caption": r["caption"],
            "description": r["alt"],
            "width": r["width"],
            "height": r["height"],
            "encodingFormat": "image/webp",
            "datePublished": r["iso_date"],
            "creator": {"@type": "Person", "name": "Sangramjeet Ghosh"},
            "about": {
                "@type": "Person",
                "name": "Sangramjeet Ghosh",
                "alternateName": ["Jeet", "JeetInTech"],
                "url": f"{BASE_URL}/",
            },
        }
        for r in records
    ]
    payload = {
        "@context": "https://schema.org",
        "@type": "ImageGallery",
        "name": "Sangramjeet Ghosh — Journey of Life Photo Archive",
        "description": (
            f"Visual timeline and {len(records)}-photo archive of Sangramjeet Ghosh "
            "(Jeet / JeetInTech) — AI/ML Systems Engineer, Full-Stack Architect, and Founder of Neuroviai."
        ),
        "url": f"{BASE_URL}/html/life.html",
        "mainEntityOfPage": f"{BASE_URL}/html/life.html",
        "author": {
            "@type": "Person",
            "name": "Sangramjeet Ghosh",
            "url": f"{BASE_URL}/",
        },
        "associatedMedia": graph_images,
        "image": [r["url"] for r in records[:12]],
    }
    return (
        '    <script type="application/ld+json">\n'
        + json.dumps(payload, indent=4, ensure_ascii=False)
        + "\n    </script>"
    )


def render_life_gallery_html(records: list[dict[str, Any]]) -> str:
    by_chap: dict[str, list[dict[str, Any]]] = {c: [] for c in CHAPTER_ORDER}
    for r in records:
        by_chap[r["chapter"]].append(r)

    parts: list[str] = []
    global_pos = 0
    for cid in CHAPTER_ORDER:
        items = by_chap[cid]
        if not items:
            continue
        meta = CHAPTER_META[cid]
        parts.append(
            f'            <section class="life-chapter" data-chapter="{cid}">\n'
            f'                <div class="life-chapter-head">\n'
            f'                    <span class="life-chapter-num">{meta["num"]}</span>\n'
            f'                    <div class="life-chapter-titles">\n'
            f'                        <h2 class="life-chapter-title">{html.escape(meta["label"])}</h2>\n'
            f'                        <p class="life-chapter-sub">{html.escape(meta["subtitle"])}</p>\n'
            f'                    </div>\n'
            f'                    <span class="life-chapter-count">{len(items)} frames</span>\n'
            f'                </div>\n'
            f'                <div class="life-grid">\n'
        )
        for r in items:
            global_pos += 1
            loading = "eager" if global_pos <= 12 else "lazy"
            prio = ' fetchpriority="high"' if global_pos <= 4 else ""
            parts.append(
                f'                    <figure id="{r["id"]}" class="life-card life-card--{r["aspect"]}" '
                f'data-index="{r["index"] - 1}" data-chapter="{cid}" data-title="{html.escape(r["title"])}" '
                f'data-date="{html.escape(r["date"])}" data-caption="{html.escape(r["caption"])}">\n'
                f'                        <a href="#{r["id"]}" class="life-card-link" aria-label="Open {html.escape(r["alt"])}">\n'
                f'                            <div class="life-card-frame">\n'
                f'                                <img src="{r["rel_from_html"]}" alt="{html.escape(r["alt"])}" '
                f'width="{r["width"]}" height="{r["height"]}" loading="{loading}" decoding="async"{prio}>\n'
                f'                                <span class="life-card-index">#{r["index"]:02d}</span>\n'
                f'                            </div>\n'
                f'                        </a>\n'
                f'                        <figcaption class="life-card-cap">\n'
                f'                            <span class="life-card-title">{html.escape(r["title"])}</span>\n'
                f'                            <span class="life-card-meta">{html.escape(r["date"])}</span>\n'
                f'                        </figcaption>\n'
                f'                    </figure>\n'
            )
        parts.append("                </div>\n            </section>\n")
    return "".join(parts).rstrip("\n")


def render_index_preview_html(records: list[dict[str, Any]]) -> str:
    featured = pick_featured(records, limit=12)
    half = max(1, len(featured) // 2)
    row_a = featured[:half]
    row_b = featured[half:]

    def build_track(items: list[dict[str, Any]], reverse: bool = False) -> str:
        # Duplicate items once for seamless CSS marquee; mark duplicate aria-hidden
        cards = []
        for dup in (False, True):
            for r in items:
                aria = ' aria-hidden="true"' if dup else ""
                cards.append(
                    f'                        <a href="./html/life.html#{r["id"]}" class="life-reel-card"{aria}>\n'
                    f'                            <figure class="life-reel-figure">\n'
                    f'                                <img src="{r["rel_from_root"]}" alt="{html.escape(r["alt"])}" '
                    f'width="{r["width"]}" height="{r["height"]}" loading="lazy" decoding="async">\n'
                    f'                                <figcaption>\n'
                    f'                                    <span class="life-reel-num">#{r["index"]:02d}</span>\n'
                    f'                                    <span class="life-reel-label">{html.escape(r["title"])}</span>\n'
                    f'                                </figcaption>\n'
                    f'                            </figure>\n'
                    f'                        </a>\n'
                )
        cls = "life-reel-track life-reel-track--reverse" if reverse else "life-reel-track"
        return f'                    <div class="{cls}">\n' + "".join(cards) + "                    </div>\n"

    return (
        '                <div class="life-reel-stage">\n'
        + build_track(row_a, reverse=False)
        + build_track(row_b, reverse=True)
        + "                </div>"
    )


def replace_between(content: str, start_marker: str, end_marker: str, body: str) -> str:
    pattern = re.compile(
        re.escape(start_marker) + r".*?" + re.escape(end_marker),
        re.DOTALL,
    )
    if not pattern.search(content):
        raise ValueError(f"Markers not found: {start_marker} ... {end_marker}")
    replacement = f"{start_marker}\n{body}\n{end_marker}"
    return pattern.sub(lambda _: replacement, content, count=1)


def update_files(records: list[dict[str, Any]]) -> None:
    if LIFE_HTML.exists():
        text = LIFE_HTML.read_text(encoding="utf-8")
        text = replace_between(text, "<!-- LIFE_JSONLD_START -->", "<!-- LIFE_JSONLD_END -->", render_life_jsonld(records))
        text = replace_between(text, "<!-- LIFE_GALLERY_START -->", "<!-- LIFE_GALLERY_END -->", render_life_gallery_html(records))
        text = re.sub(r'(<span id="lifeTotalCount">)\d+(</span>)', rf"\g<1>{len(records)}\g<2>", text)
        text = re.sub(r'(<span id="lifeVisibleCount">)\d+(</span>)', rf"\g<1>{len(records)}\g<2>", text)
        if records:
            hero_url = records[0]["url"]
            text = re.sub(
                r'(<meta property="og:image" content=")[^"]+(")',
                rf"\g<1>{hero_url}\g<2>",
                text,
            )
            text = re.sub(
                r'(<meta name="twitter:image" content=")[^"]+(")',
                rf"\g<1>{hero_url}\g<2>",
                text,
            )
        LIFE_HTML.write_text(text, encoding="utf-8")

    if INDEX_HTML.exists():
        idx_text = INDEX_HTML.read_text(encoding="utf-8")
        if "<!-- LIFE_PREVIEW_START -->" in idx_text:
            idx_text = replace_between(
                idx_text,
                "<!-- LIFE_PREVIEW_START -->",
                "<!-- LIFE_PREVIEW_END -->",
                render_index_preview_html(records),
            )
            idx_text = re.sub(
                r'(View Full Life Archive \()\d+(\+? Moments)',
                rf"\g<1>{len(records)}\g<2>",
                idx_text,
            )
        portraits = [r["url"] for r in pick_featured(records, limit=6)]
        json_urls = json.dumps(portraits)
        idx_text = re.sub(
            r'("url":\s*"https://jeetintech\.github\.io/",\s*\r?\n\s*)"image":\s*(?:"[^"]*"|\[[^\]]*\]),',
            rf'\1"image": {json_urls},',
            idx_text,
            count=1,
        )
        INDEX_HTML.write_text(idx_text, encoding="utf-8")

    if SITEMAP_XML.exists():
        today = dt.date.today().isoformat()
        sitemap_body = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n'
            '        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
            '  <url>\n'
            f'    <loc>{BASE_URL}/</loc>\n'
            f'    <lastmod>{today}</lastmod>\n'
            '    <priority>1.0</priority>\n'
            '  </url>\n'
            '  <url>\n'
            f'    <loc>{BASE_URL}/html/life.html</loc>\n'
            f'    <lastmod>{today}</lastmod>\n'
            '    <priority>0.9</priority>\n'
            + "".join(
                f'    <image:image>\n'
                f'      <image:loc>{r["url"]}</image:loc>\n'
                f'      <image:title>{html.escape(r["alt"])}</image:title>\n'
                f'      <image:caption>{html.escape(r["caption"])}</image:caption>\n'
                f'    </image:image>\n'
                for r in records
            )
            + '  </url>\n'
            '  <url>\n'
            f'    <loc>{BASE_URL}/html/gallery.html</loc>\n'
            f'    <lastmod>{today}</lastmod>\n'
            '    <priority>0.8</priority>\n'
            '  </url>\n'
            '</urlset>\n'
        )
        SITEMAP_XML.write_text(sitemap_body, encoding="utf-8")


if __name__ == "__main__":
    photos = build_photos()
    update_files(photos)
    total_kb = sum(p["size_kb"] for p in photos)
    print(f"Processed {len(photos)} photos into {OUTPUT_DIR} ({total_kb / 1024:.2f} MB total).")

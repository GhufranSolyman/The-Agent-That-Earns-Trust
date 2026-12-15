from pathlib import Path
import re

import streamlit as st


ROOT = Path(__file__).resolve().parent


def build_demo_html() -> str:
    document = (ROOT / "index.html").read_text(encoding="utf-8")
    stylesheet = (ROOT / "styles.css").read_text(encoding="utf-8")
    trust_engine = (ROOT / "trust-engine.mjs").read_text(encoding="utf-8")
    app_script = (ROOT / "app.js").read_text(encoding="utf-8")

    import_pattern = re.compile(
        r'^import\s*\{.*?\}\s*from\s*["\']\./trust-engine\.mjs["\'];\s*',
        re.DOTALL,
    )
    app_script, import_count = import_pattern.subn("", app_script, count=1)
    if import_count != 1:
        raise RuntimeError("Could not bundle the trust-engine import from app.js.")

    stylesheet_link = '<link rel="stylesheet" href="styles.css" />'
    module_script = '<script type="module" src="app.js"></script>'
    if stylesheet_link not in document or module_script not in document:
        raise RuntimeError("Could not find the demo stylesheet or module script in index.html.")

    document = document.replace(stylesheet_link, f"<style>{stylesheet}</style>", 1)
    bundled_script = re.sub(r"\bexport\s+", "", trust_engine)
    document = document.replace(
        module_script,
        f"<script type=\"module\">{bundled_script}\n{app_script}</script>",
        1,
    )
    return document


st.set_page_config(
    page_title="Trustline — Agent trust, made legible",
    page_icon="✦",
    layout="wide",
)

st.iframe(build_demo_html(), height="content", alt="Trustline trust evaluation demo")

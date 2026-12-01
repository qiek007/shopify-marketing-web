package com.yskj.shopify.web.controller;

import org.apache.commons.codec.digest.DigestUtils;
import org.jsoup.Jsoup;
import org.jsoup.nodes.DataNode;
import org.jsoup.nodes.Element;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

final class CampaignPreviewFit {
    private static final String SCRIPT = """
            document.addEventListener('DOMContentLoaded', () => {
                const content = document.getElementById('campaign-preview-content');
                if (!content || !CSS.supports('zoom', '0.5')) return;
                document.documentElement.style.overflowX = 'hidden';
                let pending = false;
                function fit() {
                    pending = false;
                    content.style.removeProperty('width');
                    content.style.removeProperty('zoom');
                    const available = content.clientWidth;
                    const required = content.scrollWidth;
                    if (available > 0 && required > available) {
                        content.style.width = required + 'px';
                        content.style.zoom = available / required;
                    }
                }
                function requestFit() {
                    if (pending) return;
                    pending = true;
                    requestAnimationFrame(fit);
                }
                window.addEventListener('resize', requestFit);
                document.addEventListener('load', requestFit, true);
                if (document.fonts) document.fonts.ready.then(requestFit);
                requestFit();
            }, {once: true});
            """;
    private static final String SCRIPT_HASH = Base64.getEncoder()
            .encodeToString(DigestUtils.sha256(SCRIPT.getBytes(StandardCharsets.UTF_8)));
    static final String CONTENT_SECURITY_POLICY =
            "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; default-src 'none'; img-src https: data:; font-src https: data:;"
                    + " style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; script-src 'sha256-"
                    + SCRIPT_HASH + "'";

    private CampaignPreviewFit() {
    }

    static byte[] render(byte[] html) {
        var document = Jsoup.parse(new String(html, StandardCharsets.UTF_8));
        document.outputSettings().prettyPrint(false);
        document.select("script, meta[http-equiv], base").remove();
        document.head().appendElement("style").appendChild(new DataNode(
                "html{scrollbar-gutter:stable}body{padding:12px}#campaign-preview-content{display:flow-root}"));
        document.head().appendElement("script").appendChild(new DataNode(SCRIPT));
        var body = document.body();
        var content = new Element("div").id("campaign-preview-content");
        content.appendChildren(body.childNodes());
        body.appendChild(content);
        return document.outerHtml().getBytes(StandardCharsets.UTF_8);
    }
}

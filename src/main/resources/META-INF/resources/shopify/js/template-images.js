(function () {
    'use strict';
    const form = document.getElementById('template-form');
    const status = document.getElementById('editor-state');
    const endpoint = new URL(form.action);
    endpoint.pathname = endpoint.pathname.replace(/\/draft\/?$/, '').replace(/\/$/, '') + '/images';
    endpoint.searchParams.set('shop', form.elements.shop.value);
    const max = 5 * 1024 * 1024;
    let pending = 0;
    const uploads = new Map();

    async function upload(file) {
        if (!/^image\/(png|jpeg|gif|webp)$/i.test(file.type))
            throw new Error('图片仅支持 PNG、JPEG、GIF 或 WebP 格式');
        if (!file.size || file.size > max) throw new Error('请选择非空且不超过 5 MiB 的图片');
        const body = new FormData();
        body.append('file', file, file.name || 'image');
        const options = { method: 'POST', credentials: 'same-origin', body,
            headers: { 'X-Template-Image': '1', Accept: 'application/json' } };
        pending++;
        if (status) status.textContent = '正在上传图片…';
        try {
            const response = window.ShopifyEmbeddedRequests
                ? await window.ShopifyEmbeddedRequests.fetch(endpoint.href, options)
                : await window.fetch(endpoint.href, options);
            if (response.redirected || [401, 403].includes(response.status))
                throw new Error('请确认登录状态和店铺营销管理权限后重试');
            const result = await response.json().catch(() => null);
            if (!response.ok || !result || !/^https:\/\/[^/]+\//i.test(result.url))
                throw new Error('图片上传失败，请检查图片格式和存储配置后重试');
            return result.url;
        } finally {
            if (--pending === 0 && status) status.textContent = '有未保存修改';
        }
    }

    function assertReady() {
        if (pending) throw new Error('图片正在上传，请等待上传完成后再保存');
    }

    function assetManager(getEditor) {
        return {
            upload: endpoint.href, embedAsBase64: false,
            uploadText: '拖放或点击上传 PNG、JPEG、GIF 或 WebP 图片，每张不超过 5 MiB',
            async uploadFile(event) {
                const files = Array.from((event.dataTransfer || event.target).files || []);
                const editor = getEditor();
                const selected = editor.getSelected();
                let applied = false;
                for (const file of files) {
                    try {
                        const src = await upload(file);
                        editor.AssetManager.add({ src, name: file.name });
                        if (!applied && selected && selected.is('image') && selected === editor.getSelected()) {
                            selected.set('src', src);
                            selected.addAttributes({ src });
                            applied = true;
                        }
                    } catch (error) {
                        if (status) status.textContent = '图片上传失败';
                        window.alert(error.message);
                    }
                }
            }
        };
    }

    // Imported HTML and older drafts may still have inline images, including CSS backgrounds.
    const inline = /data:image\/(png|jpe?g|gif|webp);base64,([a-z0-9+/=\s]+)(?=["'<>),]|$)/gi;
    async function externalize(html) {
        assertReady();
        for (const match of html.matchAll(inline)) {
            if (uploads.has(match[0])) continue;
            const type = 'image/' + match[1].toLowerCase().replace(/^jpg$/, 'jpeg');
            const encoded = match[2].replace(/\s/g, '');
            if (encoded.length > 4 * Math.ceil(max / 3)) throw new Error('单张图片不能超过 5 MiB');
            let raw;
            try { raw = window.atob(encoded); }
            catch (_) { throw new Error('内嵌图片格式错误，请重新上传'); }
            const bytes = new Uint8Array(raw.length);
            for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
            uploads.set(match[0], await upload(new Blob([bytes], { type })));
        }
        const result = html.replace(inline, key => uploads.get(key));
        if (/data:image\//i.test(result)) throw new Error('存在不支持的内嵌图片，请重新上传');
        return result;
    }

    function prepare(event, html) {
        const form = event.currentTarget;
        const submitter = event.submitter;
        try {
            assertReady();
            if (!/data:image\//i.test(html)) return html;
            const ready = html.replace(inline, key => uploads.get(key) || key);
            if (!/data:image\//i.test(ready)) return ready;
            event.preventDefault();
            externalize(html).then(() => {
                if (submitter) form.requestSubmit(submitter);
                else form.requestSubmit();
            }).catch(error => window.alert(error.message));
        } catch (error) {
            event.preventDefault();
            window.alert(error.message);
        }
        return null;
    }

    window.TemplateImages = { upload, assetManager, prepare, externalize, assertReady };
})();

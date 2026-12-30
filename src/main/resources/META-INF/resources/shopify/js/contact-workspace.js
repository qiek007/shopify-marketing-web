export function mountContacts(root, embedded = false) {
    const $ = id => document.getElementById('cv-' + id);
    if (!root) return;
    const cfg = root.dataset;
    const dialog = $('dialog');
    const filterForm = $('filters');
    const edit = $('edit');
    const consent = $('subscription');
    const listHeadings = Array.from(root.querySelectorAll('.cv2-list th'), e => e.textContent);
    const jobKey = 'contact-job:' + cfg.shop;
    const pageSize = 20;
    const consentLabels = {SUBSCRIBED:'已订阅', UNSUBSCRIBED:'已退订', NOT_SUBSCRIBED:'未订阅',
        UNKNOWN:'未知', PENDING:'待核实', INVALID:'无效', REDACTED:'已清理'};
    const actionLabels = {INSERTED:'新增', UPDATED:'更新', SKIPPED:'跳过', REJECTED:'拒绝', CONFLICT:'待复核', UNPROCESSED:'未处理'};
    const reasons = {
        PHONE_MISSING:'缺少手机号', PHONE_REQUIRED:'请填写手机号', PHONE_INVALID_OR_PENDING:'号码待核实',
        PHONE_CONFLICT:'号码已关联其他客户', IDENTITY_CONFLICT:'客户归属待复核', EMAIL_CONFLICT:'邮箱归属冲突',
        EMAIL_LINK_REVIEW:'邮箱关联待复核', PHONE_ALREADY_REGISTERED:'已登记此号码', NO_MATCH:'未匹配到客户',
        NO_CHANGE:'没有变化', INVALID_EMAIL:'邮箱格式无效', INVALID_PHONE:'号码格式无效', FILE_CONFLICT:'文件内冲突',
        VERSION_CHANGED:'档案已变化，请重新核对', PHONE_CHANGE_REVIEW:'换号需复核', PRIVACY_BLOCKED:'受隐私限制',
        CONTACT_INACTIVE:'档案已停用', UPLOAD_MISMATCH:'文件已变化，请重新上传', PREVIEW_EXPIRED:'预检已过期，请重新上传',
        STALE_CONSENT:'授权时间必须晚于最近一次退订或授权变更',CONSENT_TIME_REQUIRED:'请填写实际授权时间，不能晚于当前时间',
        CONSENT_PROOF_REQUIRED:'请填写授权来源和证据引用',
        UNKNOWN:'缺少授权', UNSUBSCRIBED:'已退订', SUPPRESSED:'已抑制', TOO_MANY_ROWS:'超出 10,000 行，请拆分文件或缩小筛选范围'
    };
    const reasonText = value => reasons[value] || value;
    const jobLabels = {
        PREVIEWING:'正在预检', READY:'预检完成，等待确认', QUEUED:'排队中', RUNNING:'处理中',
        COMPLETED:'已完成', FAILED:'任务失败', CANCELLED:'已取消', EXPIRED:'任务已过期'
    };
    let applied = {}, cursor = '', nextCursor = '', back = [], queryId = 0;
    let versioned, job, jobTimer, jobOffset = 0, dialogRevision = 0;
    let retryUpload;
    let running = false, loaded = false, searching = false;
    const changed = () => root.dispatchEvent(new Event('contacts-changed'));
    function checkScope() {
        const current=dataOf(filterForm);
        if (!loaded || searching || Object.keys({...current,...applied}).some(k=>current[k]!==applied[k]))
            throw new Error('请先点击筛选，核对结果后再操作。');
    }

    function key() {
        return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join('');
    }

    function dataOf(form) {
        const data = {};
        for (const [name, raw] of new FormData(form)) {
            const value = String(raw).trim();
            if (!value) continue;
            if (name === 'phoneRegion') data[name] = value.toUpperCase();
            else if (['hasEmail','hasPhone','smsEligible'].includes(name)) data[name] = value === 'true';
            else data[name] = value;
        }
        return data;
    }

    function notice(message, error = false) {
        $('message').textContent = message;
        $('message').classList.toggle('error', error);
    }

    async function call(op, payload) {
        const url = new URL(cfg.base + op, location.origin);
        url.searchParams.set('shop', cfg.shop);
        const response = await fetch(url, {
            method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
            headers: {'X-Contact-CSRF': cfg.csrf, 'Content-Type': 'application/json'},
            body: JSON.stringify(payload)
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result || (result.error && !result.jobId)) {
            const info = result?.message || result?.error || result?.reason;
            const fallback = {
                403: '无权操作或会话已失效，请刷新后重试。', 409: '资料已变化，请重新核对。',
                410: '下载已过期，请重新生成。', 503: '联系方式服务暂未就绪，请稍后再试。'
            };
            throw new Error(typeof info === 'string' ? reasonText(info) : fallback[response.status] || '请求失败，请重试。');
        }
        return result;
    }

    function problem(error) {
        const message = error instanceof TypeError ? '连接中断，请核对任务状态后重试。' : error.message;
        if (dialog.open) $('error').textContent = message;
        else notice(message, true);
    }

    function bind(id, event, action) {
        const el = $(id);
        if (!el) return;
        el.addEventListener(event, async e => {
            if (event === 'submit') e.preventDefault();
            if (running) return;
            running = true;
            const button = e.submitter || el;
            button.disabled = true;
            $('error').textContent = '';
            try {
                await action(e);
            } catch (error) {
                problem(error);
            } finally {
                running = false;
                button.disabled = false;
                $('prev').disabled = !back.length;
                $('next').disabled = !nextCursor;
            }
        });
    }

    function button(name, run, style) {
        const el = document.createElement('button');
        el.type = 'button';
        el.textContent = name;
        if (style) el.className = style;
        el.onclick = async () => {
            if (running) return;
            el.disabled = true;
            try { await run(); } catch (error) { problem(error); }
            finally { el.disabled = false; }
        };
        return el;
    }

    function cell(tr, value, label) {
        const td = tr.insertCell();
        if (label) td.dataset.label = label;
        if (value instanceof Node) td.appendChild(value);
        else td.textContent = value == null || value === '' ? '—' : value;
        return td;
    }

    function subTable(parent, headings, rows) {
        const table = document.createElement('table');
        const row = table.createTHead().insertRow();
        for (const label of headings) {
            const th = document.createElement('th');
            th.textContent = label;
            row.appendChild(th);
        }
        const tbody = table.createTBody();
        for (const columns of rows) {
            const tr = tbody.insertRow();
            columns.forEach(value => cell(tr, value));
        }
        parent.replaceChildren(table);
    }

    function panel(id, title) {
        dialogRevision++;
        clearTimeout(jobTimer);
        $('title').textContent = title;
        $('error').textContent = '';
        dialog.querySelectorAll('form,section').forEach(e => e.hidden = e.id !== 'cv-' + id);
        if (!dialog.open) dialog.showModal();
    }

    function showEdit(row) {
        panel('edit', row ? '复核与修改联系方式' : '新增或补号');
        edit.reset();
        const fields = edit.elements;
        fields.mode.disabled = Boolean(row);
        fields.mode.value = row ? (row.hasPhone ? 'REVIEW' : 'ENRICH') : 'ENRICH';
        fields.customerId.value = row?.customerId || '';
        fields.customerId.readOnly = Boolean(row);
        fields.email.disabled = Boolean(row && row.sourceType !== 'PHONE');
        for (const name of ['firstName','lastName']) fields[name].disabled = Boolean(row);
        versioned = row ? {customerId: row.customerId, expectedVersion: row.version} : {};
        editHint();
    }

    function editHint() {
        const mode = edit.elements.mode.value;
        $('edit-hint').textContent = {
            REVIEW:'换号后短信授权重新核实。仅填写需要更新的号码；已有抑制不会自动解除。',
            CREATE:'请填写邮箱或手机号。新建客户前会核对已有身份，短信授权需另行登记。',
            ENRICH:'仅补充已有客户的空手机号，保留邮件订阅与标签。'
        }[mode];
        edit.elements.phone.required = mode === 'ENRICH';
        edit.elements.firstName.disabled = edit.elements.lastName.disabled = mode !== 'CREATE';
    }

    function showConsent(row,restoreOnly=false) {
        panel('subscription', restoreOnly?'登记短信重新订阅':'短信授权与退订');
        consent.reset();
        versioned = {customerId: row.customerId, expectedVersion: row.version};
        $('subject').textContent = [row.displayName, row.phoneMasked, consentLabels[row.smsConsent]].filter(Boolean).join(' · ');
        const now = new Date();
        consent.elements.smsConsentAt.value = new Date(now.getTime() - now.getTimezoneOffset()*60000).toISOString().slice(0,19);
        consent.elements.smsConsent.value = row.smsConsent === 'UNSUBSCRIBED' ? 'SUBSCRIBED' : 'UNSUBSCRIBED';
        consent.elements.smsConsent.querySelector('[value="UNSUBSCRIBED"]').disabled=restoreOnly;
        if(restoreOnly)consent.elements.smsConsentAt.value='';
        consent.dataset.previous = row.smsConsent;
        consentHint();
    }

    function consentHint() {
        const positive = consent.elements.smsConsent.value === 'SUBSCRIBED';
        const renewed = positive && consent.dataset.previous === 'UNSUBSCRIBED';
        consent.elements.smsEvidenceRef.required = positive;
        $('resubscribe').hidden = !renewed;
        consent.elements.resubscribe.required = renewed;
        consent.elements.resubscribe.checked = false;
    }

    function record(row) {
        const tr = document.createElement('tr');
        const cols = [row.displayName || row.customerId, row.email, consentLabels[row.emailConsent],
            row.phoneMasked, row.phoneRegion, consentLabels[row.smsConsent] || '未知',
            row.smsEligible ? '已授权' : reasonText(row.reason) || '暂不具备'];
        cols.forEach((item, i) => cell(tr,item,listHeadings[i]));
        if (row.smsEligible) tr.cells[6].classList.add('cv2-yes');
        const actions = tr.insertCell();
        if (row.hasPhone ? cfg.review === 'true' && row.reason!=='PHONE_RESTRICTED' : cfg.write === 'true')
            actions.append(button(row.hasPhone ? '修改' : '补号', () => showEdit(row)));
        if (cfg.consent === 'true' && row.phoneMasked) actions.append(button('授权', () => showConsent(row)));
        if (cfg.review === 'true' && row.sourceType === 'PHONE') {
            actions.append(button('删除', async () => {
                if (confirm('确认删除此独立手机档案？本店所有新版联系方式文件作业及结果将失效，请先检查在途任务。原邮件导入文件保留。')) {
                    await update('review',{mode:'RETIRE',customerId:row.customerId,expectedVersion:row.version});
                }
            }, 'danger'));
        }
        if (cfg.erase === 'true' && row.sourceType === 'PHONE') {
            actions.append(button('隐私清除', async () => {
                const typed = prompt('永久清除独立手机档案及其关联资料。请输入客户 ID 核对：' + row.customerId);
                if (typed === null) return;
                if (typed !== row.customerId) throw new Error('客户 ID 不匹配，已取消清除。');
                if (confirm('隐私清除无法撤销。本店所有新版联系方式文件作业及结果将失效，请先检查在途任务。原邮件导入文件保留。确认清除？')) {
                    await update('review',{mode:'ERASE',customerId:row.customerId,expectedVersion:row.version,
                        confirmCustomerId:typed});
                }
            }, 'danger'));
        }
        if (!actions.childNodes.length) actions.textContent = '只读';
        return tr;
    }

    async function search(filters, target = '', history = []) {
        const requestId = ++queryId;
        notice('正在查询联系方式…');
        searching = true;
        loaded = false;
        let result;
        try {
            result = await call('search', {...filters, cursor:target, limit:pageSize});
        } finally {
            if (requestId===queryId) searching=false;
        }
        if (requestId !== queryId) return;
        loaded = true;
        applied = filters;
        cursor = target;
        back = history;
        nextCursor = result.nextCursor || '';
        const rows = result.rows || [];
        $('records').replaceChildren(...rows.map(record));
        $('prev').disabled = !back.length;
        $('next').disabled = !nextCursor;
        $('page').textContent = '第 ' + (back.length + 1) + ' 页 · 本页 ' + rows.length + ' 人'
            + (result.total != null ? ' · 共 ' + result.total + ' 人' : '');
        notice(rows.length ? '短信授权资格按当前档案和号码判断。实际投递还需校验通道和预算。' : '未找到符合筛选条件的客户。');
    }

    async function update(op, data) {
        const result = await call(op, {...data, idempotencyKey:key()});
        if (['CONFLICT','REJECTED'].includes(result.action)) {
            throw new Error((actionLabels[result.action] || '保存失败') + ' · ' + (reasonText(result.reason) || '请核对资料'));
        }
        if (dialog.open) dialog.close();
        changed();
        if (!embedded || loaded) await search(applied);
        notice((actionLabels[result.action] || '保存成功') + (result.reason ? ' · ' + reasonText(result.reason) : ''));
    }

    async function segments() {
        const result = await call('segment.list',{});
        const select = $('segments');
        select.replaceChildren(new Option('选择分群',''));
        for (const row of result.rows || []) {
            const option = new Option(row.name, row.segmentId || row.name);
            option.filters = typeof row.filters === 'string' ? JSON.parse(row.filters) : row.filters;
            select.add(option);
        }
        root.dispatchEvent(new Event('contact-groups'));
    }

    async function conflicts() {
        const result = await call('conflict.list',{});
        const revision = dialogRevision;
        const rows = (result.rows || []).map(row => [row.customerId, reasonText(row.reason), row.createdAt, row.status,
            button('驳回', async () => {
                if (revision !== dialogRevision || !confirm('确认驳回此冲突建议，保留原有资料？')) return;
                const data = await call('review',{mode:'DISMISS',decision:'DISMISS',eventKey:row.eventKey,idempotencyKey:key()});
                if (data.action === 'REJECTED') throw new Error(data.reason || '无法驳回');
                await conflicts();
            })]);
        if (rows.length) subTable($('conflict-rows'),['客户 ID','原因','时间','状态','操作'],rows);
        else $('conflict-rows').textContent = '当前没有待复核的冲突。';
    }

    function encode(bytes) {
        let binary = '';
        for (let i=0;i<bytes.length;i+=8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192));
        return btoa(binary);
    }

    async function download(op,request) {
        let count=1, name, type;
        const chunks=[];
        for (let index=0;index<count;index++) {
            const piece = await call(op, {...request,chunkIndex:index});
            if (index===0) {
                count = Number(piece.chunkCount ?? 1);
                name = piece.filename;
                type = piece.contentType;
                if (!Number.isInteger(count) || count<1 || count>256 || !/\.(xlsx|csv)$/i.test(name)) {
                    throw new Error('文件信息无效，请重新生成。');
                }
            }
            if (piece.fileBase64 == null || Number(piece.chunkIndex ?? 0)!==index || piece.filename!==name
                || Number(piece.chunkCount ?? 1)!==count) throw new Error('文件分片已变化，请重新下载。');
            chunks.push(Uint8Array.from(atob(piece.fileBase64), c => c.charCodeAt(0)));
        }
        const a=document.createElement('a');
        a.download=name;
        a.href=URL.createObjectURL(new Blob(chunks,{type}));
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }

    async function preview() {
        const form = $('upload');
        const file = form.elements.file.files[0];
        const format = file?.name.split('.').pop().toLowerCase();
        if (!file || !['csv','xlsx'].includes(format) || !file.size || file.size > 8 * 1024 * 1024) {
            throw new Error('请选择非空的 CSV 或 XLSX 文件，最大 8 MiB。');
        }
        const mode = form.elements.mode.value;
        if (retryUpload?.file !== file || retryUpload.mode !== mode) retryUpload = {file,mode,id:key()};
        const data = {mode,format,idempotencyKey:retryUpload.id};
        const bytes = new Uint8Array(await file.arrayBuffer());
        const size = 384*1024;
        if (bytes.length <= size) {
            data.fileBase64 = encode(bytes);
        } else {
            if (!crypto.subtle) throw new Error('分片上传需要 HTTPS 连接，请使用安全地址重新进入。');
            const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
            data.fileSha256 = Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
            const chunkCount = Math.ceil(bytes.length/size);
            for (let i=0;i<chunkCount;i++) {
                form.querySelector('[type="submit"]').textContent = '上传分片 ' + (i+1) + ' / ' + chunkCount;
                const chunk = await call('import.chunk',{...data,chunkCount,chunkIndex:i,
                    fileBase64:encode(bytes.subarray(i*size,(i+1)*size))});
                data.jobId = chunk.jobId;
            }
        }
        const result = await call('import.preview',data);
        retryUpload = null;
        form.reset();
        await startJob('import',result.jobId);
    }

    function remember(next) {
        job = next;
        $('resume').hidden = !job;
        root.dispatchEvent(new Event('contact-job'));
        try {
            if (job) sessionStorage.setItem(jobKey, JSON.stringify({type:job.type,jobId:job.jobId}));
            else sessionStorage.removeItem(jobKey);
        } catch { /* The current tab can still display the running task. */ }
    }

    async function startJob(type,jobId) {
        if (!jobId) throw new Error('任务编号无效。');
        jobOffset=0;
        remember({type,jobId});
        panel('job',type==='import'?'导入任务':'导出任务');
        $('job-rows').replaceChildren();
        $('job-summary').textContent = '';
        $('job-status').textContent = '正在读取任务…';
        for (const id of ['confirm','cancel','download','job-prev','job-next']) $(id).hidden=true;
        await refresh();
    }

    async function refresh(offset=jobOffset) {
        clearTimeout(jobTimer);
        const current=job;
        const revision = ++dialogRevision;
        const isImport=current.type==='import';
        const result=await call(isImport?'import.status':'export.status',{jobId:current.jobId,offset,limit:pageSize});
        if (revision!==dialogRevision || current!==job || !dialog.open) return;
        jobOffset=offset;
        job.digest=result.digest;
        job.status=result.status;
        const counts=result.counts || {};
        const rows=result.rows || [];
        const state=jobLabels[job.status] || job.status;
        const failure=reasonText(result.error || result.reason);
        $('job-status').textContent=state + ' · ' + job.jobId + (failure?' · '+failure:'');
        const labels={total:'总行数',processed:'已处理',...actionLabels};
        $('job-summary').textContent=Object.keys(labels).filter(k=>counts[k]!=null).map(k=>labels[k]+' '+counts[k]).join('　');
        if (rows.length) {
            subTable($('job-rows'),['行号','处理','原因','手机号','短信订阅'],rows.map(row=>[
                row.rowNumber,actionLabels[row.action] || row.action,reasonText(row.reason),row.phoneMasked,consentLabels[row.smsConsent]]));
        } else $('job-rows').replaceChildren();
        $('job-prev').hidden= !isImport || !offset;
        $('job-next').hidden= !isImport || !rows.length || offset+rows.length >= Number(counts.total || 0);
        $('confirm').hidden= cfg.write!=='true' || !isImport || job.status!=='READY' || !job.digest;
        $('cancel').hidden= !isImport || !['PREVIEWING','READY','QUEUED','RUNNING'].includes(job.status);
        $('download').hidden= !(job.status==='COMPLETED' || (isImport && ['READY','CANCELLED','FAILED'].includes(job.status)));
        if (['PREVIEWING','QUEUED','RUNNING'].includes(job.status)) {
            jobTimer=setTimeout(()=>refresh().catch(problem),2500);
        } else if (isImport && ['COMPLETED','CANCELLED','FAILED'].includes(job.status)) {
            changed();
            if (!embedded || loaded) await search(applied);
        }
    }

    bind('filters','submit',()=>{
        $('segments').value='';
        return search(dataOf(filterForm));
    });
    bind('clear','click',()=>{
        filterForm.reset();
        return search({});
    });
    bind('prev','click',()=>search(applied,back.at(-1),back.slice(0,-1)));
    bind('next','click',()=>search(applied,nextCursor,[...back,cursor]));
    bind('save','click',()=>{
        checkScope();
        if (applied.q || filterForm.elements.q.value.trim()) throw new Error('保存分群前请清空自由搜索并重新筛选。');
        $('group').reset();
        panel('group','保存为联系方式分群');
    });
    bind('group','submit',async()=>{
        await call('segment.save',{...dataOf($('group')),filters:applied,idempotencyKey:key()});
        dialog.close();
        await segments();
        notice('已保存联系方式分群。');
    });
    bind('segments','change',()=>{
        const fields=$('segments').selectedOptions[0].filters || {};
        for (const el of filterForm.elements) if (el.name) el.value=fields[el.name] ?? '';
        return search(dataOf(filterForm));
    });
    bind('conflicts','click',()=>{
        panel('conflict-panel','待复核的联系方式');
        return conflicts();
    });
    bind('new','click',()=>showEdit());
    edit.elements.mode.addEventListener('change',editHint);
    consent.elements.smsConsent.addEventListener('change',consentHint);
    bind('edit','submit',async()=>{
        const data={...dataOf(edit),...versioned,mode:edit.elements.mode.value};
        if (data.mode==='ENRICH' && !data.customerId && !data.email) throw new Error('补号需要客户 ID 或邮箱。');
        if (!data.phone && !data.email) throw new Error('请填写手机号或邮箱。');
        if (data.mode==='REVIEW' && !confirm('确认修改此档案？换号后需要重新核验短信授权。')) return;
        await update('review',data);
    });
    bind('subscription','submit',async()=>{
        const data={...dataOf(consent),...versioned,resubscribe:consent.elements.resubscribe.checked};
        data.smsConsentAt=new Date(data.smsConsentAt).toISOString();
        if (!confirm('确认记录此次短信' + (data.smsConsent==='SUBSCRIBED'?'订阅':'退订')+'？')) return;
        await update('consent',data);
    });
    bind('import','click',()=>panel('upload','导入联系方式'));
    root.querySelectorAll('[data-template]').forEach(el=>el.addEventListener('click',()=>{
        download('template',{format:el.dataset.template}).catch(problem);
    }));
    bind('upload','submit',async()=>{
        try { await preview(); }
        finally { $('upload').querySelector('[type="submit"]').textContent='开始预检'; }
    });
    bind('export','click',()=>{
        checkScope();
        $('export-form').reset();
        const clear=$('export-form').elements.includePhone;
        if (clear) clear.disabled=false;
        const scope = Object.keys(applied).map(name=>{
            const field=filterForm.elements.namedItem(name);
            return field.closest('label').firstChild.textContent.trim()+' · '+
                (field.selectedOptions?.[0]?.textContent || (name==='q'?'已指定':field.value));
        });
        $('export-scope').textContent=(scope.length ? '筛选范围为 '+scope.join('，') : '当前范围为全店客户')+
            '。最多 10,000 行，默认导出脱敏号码、地区和短信授权状态。';
        panel('export-form','导出客户名单');
    });
    $('export-form').elements.withPhone?.addEventListener('change',event=>{
        const clear=$('export-form').elements.includePhone;
        if (!clear) return;
        clear.disabled=!event.target.checked;
        if (clear.disabled) clear.checked=false;
    });
    bind('export-form','submit',async()=>{
        checkScope();
        const fields=$('export-form').elements;
        const columns=fields.withPhone ? {withPhone:fields.withPhone.checked,withRegion:fields.withRegion.checked,
            withSms:fields.withSms.checked} : {};
        const result=await call('export.create',{filters:applied,format:fields.format.value,
            ...columns,includePhone:fields.includePhone?.checked || false,idempotencyKey:key()});
        await startJob('export',result.jobId);
    });
    bind('resume','click',()=>startJob(job.type,job.jobId));
    bind('refresh','click',()=>refresh());
    bind('job-prev','click',()=>refresh(Math.max(0,jobOffset-pageSize)));
    bind('job-next','click',()=>refresh(jobOffset+pageSize));
    bind('download','click',()=>download(job.type==='import'?'import.result':'export.download',{jobId:job.jobId}));
    bind('confirm','click',async()=>{
        if (job.status!=='READY' || !confirm('确认按本次预检结果写入客户资料？')) return;
        await call('import.confirm',{jobId:job.jobId,digest:job.digest});
        await refresh(0);
    });
    bind('cancel','click',async()=>{
        if (!confirm('确认停止后续批次？已写入的记录会保留。')) return;
        clearTimeout(jobTimer);
        await call('import.cancel',{jobId:job.jobId});
        await refresh(0);
    });
    $('close').addEventListener('click',()=>{ if (!running) dialog.close(); });
    dialog.addEventListener('cancel',e=>{ if (running) e.preventDefault(); });
    dialog.addEventListener('close',()=>{
        clearTimeout(jobTimer);
        dialogRevision++;
        $('error').textContent='';
    });
    try {
        const last=JSON.parse(sessionStorage.getItem(jobKey));
        if (last?.jobId && ['import','export'].includes(last.type)) remember(last);
    } catch { /* Storage may be disabled. */ }
    if (!embedded) {
        search({}).catch(problem);
        segments().catch(problem);
    }
    return {call, showEdit, showConsent, segments, reasonText, consentLabels,
        async filter(fields={}) {
            filterForm.reset();
            for (const [key,value] of Object.entries(fields)) filterForm.elements.namedItem(key).value=String(value);
            return search(dataOf(filterForm));
        },
        upload(file) {
            if (running || dialog.open) throw new Error('请先完成正在处理的操作。');
            const form=$('upload');
            form.reset();
            if (file) {
                const transfer=new DataTransfer();
                transfer.items.add(file);
                form.elements.file.files=transfer.files;
                form.elements.mode.value='CREATE';
            }
            panel('upload','导入联系方式');
        }
    };
}
const standalone=document.getElementById('contacts-v2');
if (standalone) mountContacts(standalone);

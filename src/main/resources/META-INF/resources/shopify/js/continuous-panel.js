(function () {
    'use strict';
    var fmt = new Intl.DateTimeFormat('zh-CN', {timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
    function instant(value) {return Date.parse((value || '').trim().replace(/(\.\d{3})\d+Z$/, '$1Z'));}
    document.querySelectorAll('[data-cst]').forEach(function(el) {
        var ms = instant(el.textContent);
        if (Number.isFinite(ms)) el.textContent=fmt.format(new Date(ms)).replace(/\//g,'-');
    });
    document.querySelectorAll('.rp-api-copy').forEach(function(button) {
        var value = button.previousElementSibling;
        var feedback = button.querySelector('[role="status"]');
        var timer;
        button.addEventListener('click', async function() {
            clearTimeout(timer);
            try {
                await navigator.clipboard.writeText(value.textContent);
                feedback.textContent = '已复制';
            } catch (error) {
                var selection = window.getSelection();
                if (selection) selection.selectAllChildren(value);
                feedback.textContent = '请手动复制';
            }
            timer = setTimeout(function() { feedback.textContent = ''; }, 1800);
        });
    });
    var tasks = document.querySelector('.run-panel #tasks');
    var disclosure = tasks && tasks.querySelector('details.rp-task-disclosure');
    if (disclosure) {
        function revealTasks() {
            disclosure.open = true;
            window.requestAnimationFrame(function () {
                disclosure.querySelector('summary').focus({preventScroll: true});
                tasks.scrollIntoView({block: 'start'});
            });
        }
        document.querySelectorAll('[data-run-tasks-link]').forEach(function (link) {
            link.addEventListener('click', function (event) {
                if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                revealTasks();
                if (window.location.hash !== '#tasks') window.history.replaceState(window.history.state, '', '#tasks');
            });
        });
        if (window.location.hash === '#tasks') revealTasks();
    }
    var filter = document.querySelector('[data-run-people-filter]');
    var exportButton = document.querySelector('[data-run-people-export]');
    if (filter && exportButton) {
        function invalidateExport() {
            exportButton.disabled = true;
            exportButton.title = '筛选条件已更改，请重新查询';
        }
        filter.addEventListener('input', invalidateExport);
        filter.addEventListener('change', invalidateExport);
    }
    var clock=document.querySelector('[data-deadline]');
    if(clock) {
        var deadline=instant(clock.dataset.deadline), server=instant(clock.dataset.server), origin=performance.now();
        function tick(){
            var remaining=Math.ceil((deadline-server-(performance.now()-origin))/1000);
            if(!Number.isFinite(remaining))return;
            if(remaining<=0){clock.textContent='到时，请刷新核对';return;}
            clock.textContent=Math.floor(remaining/60)+' 分 '+String(remaining%60).padStart(2,'0')+' 秒';
            setTimeout(tick,1000);
        }
        tick();
    }
    document.querySelectorAll('form.rp-control').forEach(function(form){
        form.addEventListener('submit',function(e){
            var button=e.submitter;
            if(!button||form.dataset.busy || !window.confirm(button.value.startsWith('RETRY_')?
                '确定恢复本活动中断的处理？仅继续未完成的工作，符合条件的客户将收到真实邮件。':button.value==='FINISH'?
                '确定结束本轮接收？已接收的任务继续处理，后续新批次可能自动开启新一轮。':
                '确定取消本轮活动？未提交的邮件会停止处理，已经提交的邮件无法撤回。')){
                e.preventDefault();return;
            }
            form.elements.namedItem('confirmed').value='yes';
            form.dataset.busy='yes';
        });
    });
})();

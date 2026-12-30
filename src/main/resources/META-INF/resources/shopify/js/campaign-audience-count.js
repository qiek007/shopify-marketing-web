// Request only the total. Old nodes still return {total}; never turn an unfinished job into zero.
async function pollCampaignAudienceCount(fetchCount, signal) {
    var started = Date.now(), key = '', failures = 0;
    function pause(delay) {
        return new Promise(function (resolve, reject) {
            function abort() {
                clearTimeout(timer);
                reject(Object.assign(new Error('已取消'), {name: 'AbortError'}));
            }
            var timer = setTimeout(function () {
                signal.removeEventListener('abort', abort);
                resolve();
            }, delay);
            if (signal.aborted) abort();
            else signal.addEventListener('abort', abort, {once:true});
        });
    }
    function error(text) { return Object.assign(new Error(text), {countError:true}); }
    while (!signal.aborted) {
        if (Date.now() - started >= 300000) throw error('统计等待超时，请重试或缩小受众范围。');
        var result;
        try {
            result = await fetchCount(key);
            failures = 0;
        } catch (failure) {
            if (signal.aborted || failure.name === 'AbortError') throw failure;
            if (!failure.transient && failure.name !== 'TypeError') throw failure;
            if (++failures > 2) throw error('统计连接中断，请稍后重试。');
            await pause(1500 * failures);
            continue;
        }
        if (key && result.countKey && key !== result.countKey) throw error('受众条件已变化，请重新预览。');
        if (!result.countStatus || result.countStatus === 'READY') {
            if (!Number.isSafeInteger(result.total) || result.total < 0) throw error('统计结果无效，请重试。');
            return result;
        }
        switch (result.countStatus) {
            case 'RUNNING':
                if (!result.countKey) throw error('统计任务无效，请重试。');
                key = result.countKey;
                await pause(Date.now() - started < 10000 ? 1200 : 3000);
                break;
            case 'BUSY': throw error('客户预览繁忙，请稍后重试。');
            case 'TIMEOUT': throw error('统计超时，请重试或缩小受众范围。');
            case 'CHANGED': throw error('受众条件已变化，请重新预览。');
            case 'UNAVAILABLE': throw error('统计服务暂不可用，请稍后重试。');
            default: throw error('受众统计失败，请检查筛选条件后重试。');
        }
    }
    throw Object.assign(new Error('已取消'), {name:'AbortError'});
}

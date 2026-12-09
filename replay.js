(() => {
  const root = document.getElementById('ai3163-schedule-playback');
  const get = (id) => root.querySelector('#sp-' + id);
  const english = document.documentElement.lang === 'en';
  const text = (zh, en) => english ? en : zh;
  root.querySelector('.schedule-transport').insertAdjacentHTML('beforebegin', `
    <section class="schedule-results" aria-labelledby="sp-results-title">
      <div class="results-heading">
        <h2 id="sp-results-title">${text('全程调度结果', 'Full-run results')}</h2>
        <label class="results-scope">${text('统计范围', 'Results for')}
          <select class="form-select" id="sp-results-scope">
            <option value="all" id="sp-scope-all"></option>
            <option value="selected">${text('自选作业', 'Selected jobs')}</option>
            <option value="job" id="sp-scope-job"></option>
          </select>
        </label>
      </div>
      <details class="results-picker" id="sp-results-picker" hidden>
        <summary>${text('选择统计作业', 'Choose jobs to include in the average')} <small id="sp-results-count"></small></summary>
        <p class="text-small text-muted">${text('勾选一个或多个作业，按它们在当前调度中的结果计算平均值。', 'Select one or more jobs to average their results within this schedule.')}</p>
        <div class="viz-row results-tools">
          <label class="form-label">${text('按作业编号筛选', 'Filter by job ID')}
            <input type="search" class="form-control" id="sp-results-filter" placeholder="J007" autocomplete="off">
          </label>
          <button class="btn" id="sp-results-all" type="button">${text('全选', 'Select all')}</button>
          <button class="btn" id="sp-results-none" type="button">${text('清空', 'Clear')}</button>
        </div>
        <div class="results-choices" id="sp-results-choices" role="group" aria-label="${text('用于统计的作业', 'Jobs to average')}"></div>
      </details>
      <table class="readout-table results-table tabular-nums" aria-labelledby="sp-results-title">
        <thead><tr>
          <th scope="col" class="results-units">${text('指标（时间单位）', 'Metric (time units)')}</th>
          <th scope="col" id="sp-final-fcfs">FCFS</th>
          <th scope="col" id="sp-final-rr">RR <small id="sp-final-quantum"></small></th>
        </tr></thead>
        <tbody>
          <tr id="sp-final-wait"><th scope="row" id="sp-final-wait-label"></th></tr>
          <tr id="sp-final-turn"><th scope="row" id="sp-final-turn-label"></th></tr>
        </tbody>
      </table>
      <button type="button" class="btn results-restore" id="sp-results-restore" hidden></button>
    </section>`);
  get('readout').innerHTML = `
    <table class="readout-table" aria-label="${text('当前时刻的调度结果', 'Schedule at the current time')}">
      <thead><tr>
        <th scope="col" id="sp-now"></th>
        <th scope="col" id="sp-heading-fcfs">FCFS</th>
        <th scope="col" id="sp-heading-rr">RR <small id="sp-rr-quantum"></small></th>
      </tr></thead>
      <tbody>
        <tr id="sp-row-cpu"><th scope="row">${text('CPU 上的作业', 'Job on CPU')}</th></tr>
        <tr id="sp-row-state"><th scope="row"><span id="sp-job-label"></span> <small id="sp-arrival"></small></th></tr>
        <tr id="sp-row-wait"><th scope="row">${text('已累计等待时间', 'Waited so far')}</th></tr>
        <tr id="sp-row-time"><th scope="row" id="sp-time-label"></th></tr>
      </tbody>
    </table>`;
  const el = {
    algo: get('algorithm'), q: get('quantum'), job: get('job'), options: get('job-list'),
    jobToggle: get('job-toggle'), jobPopup: get('job-popup'), jobCount: get('job-count'),
    span: get('span'), time: get('time'), scrub: get('scrub'), domain: get('domain'),
    play: get('play'), next: get('next'), jump: get('jump'), jumpRR: get('jump-rr'), error: get('error'),
    now: get('now'), quantumLabel: get('rr-quantum'), readout: get('readout'), chart: get('chart'),
    jobLabel: get('job-label'), arrival: get('arrival'), timeLabel: get('time-label'),
    picker: get('picker'), summary: get('picker-summary'), workload: get('workload'),
    filter: get('filter'), sort: get('sort'), all: get('pick-all'), none: get('pick-none'),
    apply: get('pick-apply'), count: get('pick-count'), rows: get('pick-rows'), scroll: get('pick-scroll'),
    resultScope: get('results-scope'), scopeAll: get('scope-all'), scopeJob: get('scope-job'),
    resultPicker: get('results-picker'), resultCount: get('results-count'), resultFilter: get('results-filter'),
    resultChoices: get('results-choices'), resultAll: get('results-all'), resultNone: get('results-none'),
    resultRestore: get('results-restore'),
    finalQuantum: get('final-quantum'), waitLabel: get('final-wait-label'), turnLabel: get('final-turn-label'),
  };
  const jobs = JSON.parse(get('jobs-data').textContent)
    .map(([id, arrival, duration], index) => ({id, arrival, duration, index}));
  const arrivalJobs = [...jobs].sort((a, b) => a.arrival - b.arrival || a.index - b.index);
  const jobById = new Map(jobs.map((job) => [job.id, job]));
  const listSorts = {
    'arrival-asc': (a, b) => a.arrival - b.arrival || a.index - b.index,
    'arrival-desc': (a, b) => b.arrival - a.arrival || a.index - b.index,
    'duration-asc': (a, b) => a.duration - b.duration || a.index - b.index,
    'duration-desc': (a, b) => b.duration - a.duration || a.index - b.index,
  };
  const jobColors = {
    J004:'#BCD9EC', J001:'#BFE2D6', J002:'#F5DBAA', J003:'#DCD3EE',
    J007:'#F0BFB7', J005:'#D6E5C1', J006:'#BDE5E9', J008:'#EAD4C2',
    J010:'#EACBE2', J009:'#CDD5ED', J011:'#EFE5AB', J012:'#CCE6D8',
    J016:'#C9C5EC', J015:'#BEDDEF', J013:'#EBD8AC', J014:'#DECCE6',
  };
  const palette = Object.values(jobColors);
  const jobColor = (id) => jobColors[id] ?? palette[(Number(id.slice(1)) - 1) % palette.length];
  const storageKey = text('cpu-scheduling-gantt', 'cpu-scheduling-gantt-en');
  const allowedSpans = new Set([30,60,240,1200]);
  const state = {
    mode:'compare', q:10, t:25, job:'J007', span:60, included:null, resultScope:'all', resultIds:[]
  };
  el.resultRestore.textContent = text('用全部 ' + jobs.length + ' 个作业重新运行', 'Rerun all ' + jobs.length + ' jobs');
  const algorithms = ['fcfs', 'rr'];
  const columns = {};
  for (const algo of algorithms) {
    const column = {heading: get('heading-' + algo), finalHeading: get('final-' + algo)};
    for (const metric of ['cpu', 'state', 'wait', 'time']) {
      column[metric] = get('row-' + metric).insertCell();
    }
    column.finalWait = get('final-wait').insertCell();
    column.finalTurn = get('final-turn').insertCell();
    columns[algo] = column;
  }
  const names = {
    future: text('未到达', 'Not yet arrived'), waiting: text('就绪等待', 'Waiting'),
    running: text('正在运行', 'Running'), done: text('已完成', 'Completed'),
  };
  const cpuIdle = text('CPU 空闲', 'CPU idle');
  const genericJumpLabel = el.jump.textContent;
  const fmt = new Intl.NumberFormat(document.documentElement.lang, {maximumFractionDigits:6, useGrouping:false});
  const number = (v) => fmt.format(v);
  const averageFormat = new Intl.NumberFormat(document.documentElement.lang, {
    useGrouping:false, minimumFractionDigits:4, maximumFractionDigits:4, roundingMode:'halfEven'
  });
  // Match the notebook's four-place rounding, including exact binary halfway values.
  const average = (sum, count) => averageFormat.format((sum / count).toFixed(20));
  const chartText = document.createElement('canvas').getContext('2d');
  chartText.font = '12px '+getComputedStyle(el.chart).fontFamily;
  let scheduledJobs = arrivalJobs;
  let trackableIds = [], matchingIds = [], activeOption = -1;
  const draft = new Set();
  let pickerRendered = false;

  function updateWorkload() {
    const included = state.included && new Set(state.included);
    scheduledJobs = included ? arrivalJobs.filter((job) => included.has(job.id)) : arrivalJobs;
    if (included && !included.has(state.job)) state.job = scheduledJobs[0].id;
    draft.clear();
    for (const {id} of scheduledJobs) draft.add(id);
    el.workload.textContent = included
      ? text('自选回放 · '+scheduledJobs.length+' / '+jobs.length+' 个作业', 'Custom replay · '+scheduledJobs.length+' of '+jobs.length+' jobs')
      : text('全部 '+jobs.length+' 个作业', 'All '+jobs.length+' jobs');
    trackableIds = scheduledJobs.map((job) => job.id).sort();
    schedules.fcfs = simulate(scheduledJobs, 'fcfs');
    schedules.rr = simulate(scheduledJobs, 'rr', state.q);
    state.resultIds = state.resultIds.filter((id) => schedules.fcfs.byJob.has(id));
    el.resultFilter.value = '';
    if (el.resultPicker.open) renderResultChoices();
  }

  function renderResultChoices() {
    const query = el.resultFilter.value.trim().toUpperCase();
    const selected = new Set(state.resultIds);
    const list = document.createDocumentFragment();
    for (const id of trackableIds) {
      if (!id.includes(query)) continue;
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = id;
      checkbox.checked = selected.has(id);
      label.append(checkbox, id);
      list.append(label);
    }
    if (!list.childElementCount) list.append(text('没有匹配的作业', 'No matching jobs'));
    el.resultChoices.replaceChildren(list);
    el.resultChoices.scrollTop = 0;
  }

  function showFinalResults() {
    const single = state.resultScope === 'job';
    const custom = state.resultScope === 'selected';
    let sample = scheduledJobs;
    if (single) sample = [jobById.get(state.job)];
    if (custom) sample = state.resultIds.map((id) => jobById.get(id));
    const count = sample.length;
    el.resultScope.value = state.resultScope;
    el.scopeAll.textContent = state.included
      ? text('本次参与的 ' + scheduledJobs.length + ' 个作业', 'All scheduled jobs (' + scheduledJobs.length + ')')
      : text('全部 ' + jobs.length + ' 个作业', 'All ' + jobs.length + ' jobs');
    el.scopeJob.textContent = text('追踪作业 ' + state.job, 'Tracked job ' + state.job);
    el.resultPicker.hidden = !custom;
    el.resultRestore.hidden = !state.included;
    if (custom) {
      const ids = count > 0 && count <= 4 ? ' · ' + state.resultIds.join(', ') : '';
      el.resultCount.textContent = text('已选 ' + count + ' / ' + scheduledJobs.length,
        count + ' of ' + scheduledJobs.length + ' selected') + ids;
      el.resultAll.disabled = count === scheduledJobs.length;
      el.resultNone.disabled = count === 0;
    }
    el.waitLabel.textContent = single ? text('总等待时间', 'Total waiting time') : text('平均等待时间', 'Average waiting time');
    el.turnLabel.textContent = single ? text('周转时间', 'Turnaround time') : text('平均周转时间', 'Average turnaround time');
    el.finalQuantum.textContent = el.quantumLabel.textContent;
    for (const algo of visibleAlgorithms) {
      const column = columns[algo];
      if (!count) {
        column.finalWait.textContent = column.finalTurn.textContent = '—';
        continue;
      }
      let totalWaiting = 0, totalTurnaround = 0;
      for (const job of sample) {
        const turnaround = schedules[algo].byJob.get(job.id).finished - job.arrival;
        totalTurnaround += turnaround;
        totalWaiting += turnaround - job.duration;
      }
      column.finalWait.textContent = single ? number(totalWaiting) : average(totalWaiting, count);
      column.finalTurn.textContent = single ? number(totalTurnaround) : average(totalTurnaround, count);
    }
  }

  function updatePickerActions() {
    const changed = draft.size !== scheduledJobs.length || scheduledJobs.some((job) => !draft.has(job.id));
    el.count.textContent = text('已选 '+draft.size+' / '+jobs.length, draft.size+' of '+jobs.length+' selected');
    if (!draft.size) el.count.textContent += text('，至少勾选 1 个', '. Select at least one job.');
    el.all.disabled = draft.size === jobs.length;
    el.none.disabled = draft.size === 0;
    el.apply.disabled = draft.size === 0 || !changed;
  }

  function renderPicker(resetScroll = false) {
    const filter = el.filter.value.trim().toUpperCase();
    const matches = jobs.filter((job) => job.id.includes(filter));
    const compare = listSorts[el.sort.value];
    if (compare) matches.sort(compare);
    el.rows.innerHTML = matches.map(({id, arrival, duration}) =>
      '<tr><td><input id="pick-'+id+'" type="checkbox" value="'+id+'" aria-label="'+text('参与调度 ', 'Include ')+id+'"'
        +(draft.has(id) ? ' checked' : '')+'></td><th scope="row"><label for="pick-'+id+'">'+id
        +'</label></th><td>'+arrival+'</td><td>'+duration+'</td></tr>'
    ).join('') || '<tr><td class="workload-empty" colspan="4">'+text('没有匹配的作业', 'No matching jobs')+'</td></tr>';
    if (resetScroll) el.scroll.scrollTop = 0;
    updatePickerActions();
  }

  function simulate(jobs, algo, quantum) {
    const segments = [];
    const byJob = new Map(jobs.map((job) => [job.id, {segments:[], finished:0}]));
    const queue = [];
    let pending = 0, head = 0, time = 0;
    function admit() {
      while (pending < jobs.length && jobs[pending].arrival <= time) {
        const job = jobs[pending++];
        queue.push({job, remaining:job.duration});
      }
    }
    function record(id, stop) {
      const segment = {id, start:time, end:stop};
      segments.push(segment);
      time = stop;
      if (id !== null) byJob.get(id).segments.push(segment);
    }
    while (pending < jobs.length || head < queue.length) {
      admit();
      if (head === queue.length) {
        record(null, jobs[pending].arrival);
        admit();
      }
      const entry = queue[head++];
      const used = algo === 'fcfs' ? entry.remaining : Math.min(entry.remaining, quantum);
      record(entry.job.id, time + used);
      entry.remaining -= used;
      admit();
      if (entry.remaining > 0) queue.push(entry);
      else byJob.get(entry.job.id).finished = time;
      if (head > 4096 && head * 2 > queue.length) {
        queue.splice(0, head);
        head = 0;
      }
    }
    return {segments, byJob, end:time};
  }

  function firstEndingAfter(segments, t) {
    let low=0, high=segments.length;
    while (low < high) {
      const middle=(low+high) >>> 1;
      if (segments[middle].end <= t) low=middle+1;
      else high=middle;
    }
    return low;
  }

  function jobStatus(job, record, t, active) {
    const run = record.segments.reduce((sum, part) =>
      sum + Math.max(0, Math.min(part.end, t) - part.start), 0);
    const waiting = Math.max(0, Math.min(t, record.finished) - job.arrival - run);
    let category;
    if (t < job.arrival) category='future';
    else if (t >= record.finished) category='done';
    else category=active?.id === job.id ? 'running' : 'waiting';
    return {category, waiting, remaining:job.duration-run};
  }

  function jobLane(job, record, end) {
    const intervals = [{start:0,end:job.arrival,category:'future'}];
    let previous = job.arrival;
    for (const burst of record.segments) {
      if (burst.start > previous) intervals.push({start:previous,end:burst.start,category:'waiting'});
      intervals.push({...burst,category:'running'});
      previous = burst.end;
    }
    intervals.push({start:record.finished,end,category:'done'});
    return intervals;
  }

  const schedules = {};
  let visibleAlgorithms = [], trackedLanes = {}, endTime = 0, nextEvent = Infinity;
  let raf=0, lastFrame=0, view;
  let transientTime=0;
  function syncForm() {
    el.algo.value=state.mode; el.q.value=state.q; el.job.value=state.job; el.span.value=state.span;
    el.q.disabled=state.mode==='fcfs';
  }
  function updateTrackedLanes() {
    const job = jobById.get(state.job);
    el.jobLabel.textContent = text(job.id + ' 的状态', 'Status of ' + job.id);
    el.arrival.textContent = text('时刻 ' + number(job.arrival) + ' 到达', 'Arrives at ' + number(job.arrival));
    for (const algo of visibleAlgorithms) {
      const schedule = schedules[algo];
      trackedLanes[algo] = jobLane(job, schedule.byJob.get(job.id), endTime);
    }
  }
  function configure() {
    const compare = state.mode === 'compare';
    visibleAlgorithms = compare ? algorithms : [state.mode];
    for (const algo of algorithms) {
      const hidden = !visibleAlgorithms.includes(algo);
      for (const cell of Object.values(columns[algo])) cell.hidden = hidden;
    }
    el.jump.textContent = compare ? text('FCFS 首次运行', 'First run in FCFS') : genericJumpLabel;
    el.jumpRR.hidden = !compare;
    el.quantumLabel.textContent = text('时间片 ', 'Quantum ') + number(state.q);
    endTime = Math.max(...visibleAlgorithms.map((algo) => schedules[algo].end));
    el.scrub.max = endTime;
    el.time.max = endTime;
    el.domain.textContent = '0 – ' + number(endTime);
    state.t = Math.max(0, Math.min(state.t, endTime));
    updateTrackedLanes();
    showFinalResults();
    draw();
  }
  function changing(saved) {
    if (!saved || typeof saved !== 'object') return;
    if (saved.mode === 'compare' || algorithms.includes(saved.mode)) state.mode = saved.mode;
    if (Number.isInteger(saved.q)&&saved.q>0) state.q=saved.q;
    if (typeof saved.t==='number'&&Number.isFinite(saved.t)) state.t=saved.t;
    if (jobById.has(saved.job)) state.job=saved.job;
    if (allowedSpans.has(saved.span)) state.span=saved.span;
    if (['all', 'job', 'selected'].includes(saved.resultScope)) state.resultScope = saved.resultScope;
    if (Array.isArray(saved.resultIds)) state.resultIds = [...new Set(saved.resultIds.filter((id) => jobById.has(id)))];
    if (Array.isArray(saved.included)) {
      const included = [...new Set(saved.included.filter((id) => jobById.has(id)))];
      if (included.length && included.length < jobs.length) state.included = included;
    }
  }
  function remember() {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // The controls still work when storage is disabled.
    }
  }

  function setTime(t, storeValue=true) {
    if (!Number.isFinite(t)) return;
    state.t=Math.max(0,Math.min(t,endTime));
    draw();
    if (storeValue) remember();
  }

  function draw() {
    const t=state.t;
    el.time.value=String(t);
    el.scrub.value=String(Math.round(t));
    const timeText = text('时刻 ', 'Time ')+number(t);
    el.now.textContent=timeText;
    el.scrub.setAttribute('aria-valuetext',timeText);
    const job = jobById.get(state.job);
    const allFinished = visibleAlgorithms.every((algo) => schedules[algo].byJob.get(job.id).finished <= t);
    el.timeLabel.textContent = allFinished ? text('完成时刻', 'Finish time') : text('剩余运行时间', 'Remaining runtime');
    const description = [timeText];
    nextEvent = Infinity;
    for (const algo of visibleAlgorithms) {
      const schedule = schedules[algo];
      const active = schedule.segments[firstEndingAfter(schedule.segments, t)];
      const record = schedule.byJob.get(job.id);
      const status = jobStatus(job, record, t, active);
      if (active) nextEvent = Math.min(nextEvent, active.end);
      let cpuStatus = cpuIdle;
      if (active?.id) cpuStatus = text('CPU 正在运行 ', 'CPU running ') + active.id;
      if (t >= schedule.end) cpuStatus = text('全部作业已完成', 'All jobs completed');
      const column = columns[algo];
      column.cpu.textContent = active?.id || cpuStatus;
      column.state.textContent = status.category === 'waiting' ? text('等待 CPU', 'Waiting for CPU') : names[status.category];
      column.wait.textContent = number(status.waiting);
      column.time.textContent = number(allFinished ? record.finished : status.remaining);
      description.push(algo.toUpperCase() + ' · ' + cpuStatus + ' · ' + job.id + ' · ' + names[status.category]);
    }
    el.next.disabled = !Number.isFinite(nextEvent);
    el.chart.setAttribute('aria-label', description.join('. '));
    const width=Math.floor(el.chart.clientWidth);
    if (width<180) return;
    const left=width<450?48:74;
    const right=width-19, span=Math.min(state.span,endTime);
    const start=Math.max(0,Math.min(t-span/2,endTime-span));
    const end=start+span;
    const x = (value)=>left+(value-start)*(right-left)/(end-start);
    view={start,end,left,right,width};
    const groupHeight = 100;
    const axisY = groupHeight * visibleAlgorithms.length;
    const height = axisY + 40;
    el.chart.setAttribute('viewBox','0 0 '+width+' '+height);
    el.chart.setAttribute('height',height);
    const parts=[];
    const mark=(xx, yy, txt, css, align='start') =>
      parts.push('<text class="'+css+'" x="'+xx+'" y="'+yy+'" text-anchor="'+align+'" font-size="11px">'+txt+'</text>');
    const line=(x1,y1,x2,y2,css) =>
      parts.push('<line class="'+css+'" x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'"/>');
    const increment=span/(width<480?4:6);
    const magnitude=10**Math.floor(Math.log10(increment));
    const step=Math.max(1,([1,2,3,5,10].find((n)=>n*magnitude>=increment)||10)*magnitude);
    for (let tick=Math.ceil(start/step)*step; tick<=end; tick+=step) {
      const xx=x(tick);
      line(xx,20,xx,axisY,'axis-line');
      mark(xx,axisY+17,number(tick),'axis-text','middle');
    }
    function drawLane(items,y,selected) {
      const from=firstEndingAfter(items,start);
      for (let i=from; i<items.length && items[i].start<end; i++) {
        const segment=items[i];
        const clipStart=Math.max(segment.start,start);
        const clipEnd=Math.min(segment.end,end);
        const px=x(clipStart), segmentWidth=x(clipEnd)-px;
        if (segmentWidth<=0) continue;
        const isJobSlice = !selected && Boolean(segment.id);
        const cssClass = isJobSlice
          ? (segment.id === state.job ? 'job-slice selected-job' : 'job-slice')
          : 'lane-' + (selected ? segment.category : 'future');
        const fill = isJobSlice ? ' fill="' + jobColor(segment.id) + '"' : '';
        const caption=selected?names[segment.category]:segment.id||cpuIdle;
        const tooltip=caption+' ['+number(segment.start)+', '+number(segment.end)+')';
        parts.push('<rect class="'+cssClass+'"'+fill+' x="'+(px+0.45)+'" y="'+y
          +'" width="'+Math.max(0.1,segmentWidth-0.9)+'" height="29" rx="2"><title>'+tooltip+'</title></rect>');
        if (segmentWidth >= chartText.measureText(caption).width + 6) {
          mark(px+segmentWidth/2,y+19,caption,'mark-text','middle');
        }
      }
    }
    visibleAlgorithms.forEach((algo,index) => {
      const top = index * groupHeight;
      parts.push('<g data-algorithm="'+algo+'">');
      mark(2,top+16,algo.toUpperCase(),'algorithm-heading');
      mark(2,top+46,'CPU','lane-label');
      mark(2,top+81,state.job,'lane-label');
      drawLane(schedules[algo].segments,top+27,false);
      drawLane(trackedLanes[algo],top+62,true);
      parts.push('</g>');
    });
    line(left,axisY,right,axisY,'axis-line');
    line(x(t),20,x(t),axisY,'cursor-line');
    mark(right,axisY+36,text('仿真时间单位','Simulation time units'),'axis-text','end');
    el.chart.innerHTML=parts.join('');
  }

  function pause() {
    if (raf) cancelAnimationFrame(raf);
    raf=0; lastFrame=0;
    el.play.textContent=text('播放','Play');
    el.play.setAttribute('aria-pressed','false');
    el.readout.setAttribute('aria-live','polite');
  }
  function playback(stamp) {
    if (!lastFrame) lastFrame=stamp;
    transientTime+=Math.min(45,stamp-lastFrame)*Math.max(12,state.span/3)/1000;
    lastFrame=stamp;
    const next=Math.min(endTime,Math.max(state.t,Math.floor(transientTime)));
    if (next!==state.t) setTime(next,false);
    if (next>=endTime) { pause(); remember(); return; }
    raf=requestAnimationFrame(playback);
  }
  function problem(message='', field=null) {
    el.error.hidden=!message;
    el.error.textContent=message;
    for (const item of [el.q,el.job,el.time]) item.setAttribute('aria-invalid',item===field?'true':'false');
  }
  el.picker.addEventListener('toggle',()=>{
    if (el.picker.open && !pickerRendered) {
      renderPicker(true);
      pickerRendered = true;
    }
  });
  el.resultScope.addEventListener('change', () => {
    state.resultScope = el.resultScope.value;
    el.resultPicker.open = state.resultScope === 'selected';
    showFinalResults(); remember();
  });
  el.resultPicker.addEventListener('toggle', () => {
    if (el.resultPicker.open) renderResultChoices();
  });
  el.resultFilter.addEventListener('input', renderResultChoices);
  el.resultChoices.addEventListener('change', (event) => {
    const checkbox = event.target;
    if (!checkbox.matches('input[type="checkbox"]')) return;
    if (checkbox.checked) state.resultIds.push(checkbox.value);
    else state.resultIds = state.resultIds.filter((id) => id !== checkbox.value);
    showFinalResults(); remember();
  });
  function selectResultGroup(ids) {
    state.resultIds = ids;
    renderResultChoices(); showFinalResults(); remember();
  }
  el.resultAll.addEventListener('click', () => selectResultGroup([...trackableIds]));
  el.resultNone.addEventListener('click', () => selectResultGroup([]));
  el.filter.addEventListener('input',()=>renderPicker(true));
  el.sort.addEventListener('change',()=>renderPicker(true));
  el.rows.addEventListener('change',(event)=>{
    const checkbox = event.target;
    if (!checkbox.matches('input[type="checkbox"]')) return;
    if (checkbox.checked) draft.add(checkbox.value);
    else draft.delete(checkbox.value);
    updatePickerActions();
  });
  el.all.addEventListener('click',()=>{
    for (const {id} of jobs) draft.add(id);
    renderPicker();
  });
  el.none.addEventListener('click',()=>{
    draft.clear();
    renderPicker();
  });
  function applyWorkload(included) {
    pause(); problem();
    state.included = included;
    updateWorkload();
    state.t = state.included ? scheduledJobs[0].arrival : 0;
    syncForm(); configure(); remember();
    if (pickerRendered) renderPicker();
    el.picker.open = false;
  }
  el.apply.addEventListener('click',()=>{
    applyWorkload(draft.size === jobs.length ? null : [...draft]);
    el.summary.focus();
  });
  el.resultRestore.addEventListener('click', () => {
    state.resultScope = 'all';
    el.resultPicker.open = false;
    applyWorkload(null);
    el.resultScope.focus();
  });
  el.algo.addEventListener('change',()=>{
    pause(); problem(); state.mode=el.algo.value; syncForm(); configure(); remember();
  });
  el.q.addEventListener('focus',pause);
  el.time.addEventListener('focus',pause);
  el.q.addEventListener('change',()=>{
    pause();
    const q=Number(el.q.value);
    if (!Number.isInteger(q)||q<1) {
      problem(text('请输入大于 0 的整数时间片。', 'Enter a positive integer for the RR quantum.'), el.q);
      el.q.value = state.q;
      return;
    }
    problem(); state.q=q;
    schedules.rr = simulate(scheduledJobs, 'rr', q);
    configure(); remember();
  });
  function trackJob(id) {
    pause();
    if (!jobById.has(id)) { problem(text('请输入有效的作业编号，例如 J007。', 'Enter a valid job ID, such as J007.'),el.job); return; }
    if (!schedules.fcfs.byJob.has(id)) { problem(id+text(' 未参与当前回放，请选择已参与的作业。', ' is excluded from this replay. Choose a job included in the workload.'),el.job); return; }
    problem(); state.job=id; el.job.value=id;
    updateTrackedLanes(); showFinalResults(); draw(); remember();
  }

  function setTrackerExpanded(expanded) {
    el.jobPopup.hidden = !expanded;
    el.job.setAttribute('aria-expanded', String(expanded));
    el.jobToggle.setAttribute('aria-expanded', String(expanded));
    el.job.removeAttribute('aria-activedescendant');
    activeOption = -1;
  }

  function showTrackableIds(query = '') {
    const search = query.trim().toUpperCase();
    matchingIds = trackableIds.filter((id) => id.includes(search));
    el.options.innerHTML = matchingIds.map((id) =>
      '<li id="track-'+id+'" role="option" data-job="'+id+'" aria-selected="'+(id===state.job)+'">'+id+'</li>'
    ).join('');
    const suffix = text(search ? ' 个匹配作业' : ' 个可追踪作业',
      (search ? ' matching ' : ' trackable ') + (matchingIds.length===1 ? 'job' : 'jobs'));
    el.jobCount.textContent = matchingIds.length ? matchingIds.length + suffix : text('没有匹配的作业','No matching jobs');
    setTrackerExpanded(true);
    el.options.scrollTop = 0;
  }

  function chooseTrackedJob(id) {
    trackJob(id);
    setTrackerExpanded(false);
  }

  el.job.addEventListener('focus',()=>{
    showTrackableIds();
    el.job.select();
  });
  el.job.addEventListener('click',()=>{
    if (el.jobPopup.hidden) showTrackableIds();
  });
  el.job.addEventListener('input',()=>showTrackableIds(el.job.value));
  el.job.addEventListener('change',()=>{
    const id = el.job.value.trim().toUpperCase();
    if (id !== state.job) trackJob(id);
    else el.job.value = state.job;
  });
  el.job.addEventListener('blur',()=>setTrackerExpanded(false));
  el.jobToggle.addEventListener('mousedown',(event)=>event.preventDefault());
  el.jobToggle.addEventListener('click',()=>{
    if (!el.jobPopup.hidden) { setTrackerExpanded(false); return; }
    if (document.activeElement !== el.job) el.job.focus({preventScroll:true});
    else showTrackableIds();
    el.job.select();
  });
  el.options.addEventListener('mousedown',(event)=>event.preventDefault());
  el.options.addEventListener('click',(event)=>{
    const option = event.target.closest('[data-job]');
    if (option) chooseTrackedJob(option.dataset.job);
  });
  el.job.addEventListener('keydown',(event)=>{
    if (event.isComposing) return;
    if (event.key==='ArrowDown'||event.key==='ArrowUp') {
      event.preventDefault();
      if (el.jobPopup.hidden) showTrackableIds();
      if (!matchingIds.length) return;
      const direction = event.key==='ArrowDown' ? 1 : -1;
      el.options.children[activeOption]?.classList.remove('tracker-option-active');
      const next = activeOption<0 && direction<0 ? matchingIds.length-1 : activeOption+direction;
      activeOption = Math.max(0,Math.min(next,matchingIds.length-1));
      const option = el.options.children[activeOption];
      option.classList.add('tracker-option-active');
      el.job.setAttribute('aria-activedescendant',option.id);
      option.scrollIntoView({block:'nearest'});
    } else if (event.key==='Enter'&&!el.jobPopup.hidden) {
      event.preventDefault();
      const id = matchingIds[activeOption] || (matchingIds.length===1
        ? matchingIds[0] : el.job.value.trim().toUpperCase());
      chooseTrackedJob(id);
    } else if (event.key==='Escape'&&!el.jobPopup.hidden) {
      event.preventDefault();
      el.job.value = state.job;
      setTrackerExpanded(false);
    }
  });
  el.span.addEventListener('change',()=>{ state.span=Number(el.span.value); draw(); remember(); });
  el.time.addEventListener('change',()=>{
    pause();
    const time=el.time.valueAsNumber;
    if (!Number.isFinite(time)||time<0||time>endTime) {
      problem(text('时刻请输入 0 到 '+number(endTime)+' 之间的数。','Enter a time from 0 to '+number(endTime)+'.'),el.time); return;
    }
    problem(); setTime(time);
  });
  el.scrub.addEventListener('input',()=>{ pause(); problem(); setTime(Number(el.scrub.value),false); });
  el.scrub.addEventListener('change',remember);
  el.next.addEventListener('click',()=>{
    if (Number.isFinite(nextEvent)) { pause(); problem(); setTime(nextEvent); }
  });
  function jumpToFirstRun(algo) {
    pause(); problem(); setTime(schedules[algo].byJob.get(state.job).segments[0].start);
  }
  el.jump.addEventListener('click',()=>jumpToFirstRun(visibleAlgorithms[0]));
  el.jumpRR.addEventListener('click',()=>jumpToFirstRun('rr'));
  el.play.addEventListener('click',()=>{
    if (raf) { pause(); remember(); return; }
    if (state.t===endTime) setTime(0,false);
    transientTime=state.t;
    el.play.textContent=text('暂停','Pause'); el.play.setAttribute('aria-pressed','true');
    el.readout.setAttribute('aria-live','off');
    raf=requestAnimationFrame(playback);
  });
  el.chart.addEventListener('click',(event)=>{
    const bounds=el.chart.getBoundingClientRect();
    if (!view) return;
    const x=(event.clientX-bounds.left)*view.width/bounds.width;
    if (x<view.left||x>view.right) return;
    pause(); problem();
    setTime(Math.round((view.start+(x-view.left)/(view.right-view.left)*(view.end-view.start))*10)/10);
  });
  try {
    changing(JSON.parse(sessionStorage.getItem(storageKey)));
  } catch {
    // Use the defaults when there is no readable session.
  }
  if (new URLSearchParams(location.search).get('view') === 'compare') state.mode = 'compare';
  updateWorkload(); syncForm(); configure();
  if (state.resultScope === 'selected' && !state.resultIds.length) el.resultPicker.open = true;
  new ResizeObserver(draw).observe(el.chart);
})();

/* 四个独立试用区只初始化当前页面。 */
(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);

  function chain() {
    const blocks = [...document.querySelectorAll('.block')];
    const steps = [...document.querySelectorAll('[data-step]')];
    const count = $('#entry'), recalc = $('#relink'), msg = $('#chainMsg');
    let amount = 6, savedHash, tailHash, revision = 0;
    const encode = new TextEncoder();
    async function digest(text) {
      const result = await crypto.subtle.digest('SHA-256', encode.encode(text));
      return Array.from(new Uint8Array(result), v => v.toString(16).padStart(2,'0')).join('');
    }
    function print(i, prev, hash) {
      const write = (selector, value) => {
        const node = blocks[i].querySelector(selector);
        node.textContent = value.slice(0, 8);
        node.title = value;
      };
      if (prev) write('[data-prev]', prev);
      write('[data-digest]', hash);
    }
    function failure() {
      msg.textContent = '当前浏览器无法计算 SHA-256，请使用 HTTPS 或本机预览。';
      recalc.disabled = true;
      steps.forEach(button => button.disabled = true);
    }
    async function start() {
      const first = await digest('01|开仓');
      print(0, null, first);
      async function render(rebuild) {
        const ticket = ++revision;
        count.textContent = '入库 ' + amount + ' 件';
        steps[0].disabled = amount === 0;
        steps[1].disabled = amount === 99;
        recalc.disabled = true;
        const second = await digest('02|' + first + '|' + count.textContent);
        if (ticket !== revision) return;
        if (rebuild) {
          const last = await digest('03|' + second + '|盘点');
          if (ticket !== revision) return;
          savedHash = second;
          tailHash = last;
        }
        print(1, first, second);
        print(2, savedHash, tailHash);
        const broken = savedHash !== second;
        blocks[2].classList.toggle('broken', broken);
        recalc.disabled = !broken;
        msg.textContent = broken
          ? '链接已断开。区块 03 保存的哈希与区块 02 不再匹配。'
          : ticket > 1 ? '链接已恢复。区块 03 引用了最新的哈希。' : '三个区块已连接。试着改变入库数量。';
      }
      await render(true);
      steps.forEach(button => button.onclick = () => {
        amount += Number(button.dataset.step);
        render(false).catch(failure);
      });
      recalc.onclick = () => render(true).catch(failure);
    }
    start().catch(failure);
  }

  function design() {
    const input = $('#pigment'), note = $('#swatchNote');
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently:true });
    const tone = rgb => '#' + rgb.map(v => v.toString(16).padStart(2,'0')).join('').toUpperCase();
    const luminance = rgb => rgb.map(v => {
      v /= 255;
      return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
    }).reduce((sum,v,i) => sum + v * [.2126,.7152,.0722][i],0);
    const stops = Array.from({length:11}, (_,i) => {
      const el = document.createElement('button');
      el.onclick = () => copy(el.dataset.hex, '已复制 ' + el.dataset.hex);
      $('.ramp').append(el);
      return el;
    });
    async function copy(text, success) {
      try {
        await navigator.clipboard.writeText(text);
        note.textContent = success;
      } catch {
        // 剪贴板被禁用时保留完整文本供键盘复制。
        const field = document.createElement('textarea');
        field.value = text;
        field.setAttribute('aria-label','手动复制色值');
        note.replaceChildren(field);
        field.focus();
        field.select();
      }
    }
    $('.copy-palette').onclick = () => {
      const lines = stops.map((el,i) => '  --brand-' + (i === 0 ? 50 : i === 10 ? 950 : i * 100) + ': ' + el.dataset.hex + ';');
      copy(':root {\n' + lines.join('\n') + '\n}', '已复制 11 个 CSS 变量');
    };
    function render() {
      const base = input.value.toUpperCase();
      const rgb = base.slice(1).match(/../g).map(pair => parseInt(pair,16));
      const l = luminance(rgb);
      const pivot = Math.min(10,Math.max(0,Math.round(10 * (1 - Math.cbrt(l)))));
      $('#hexCode').textContent = base;
      $('.product-actions .launch').href = 'https://design.azi36.com/tools/contrast/?c=' + base.slice(1).toLowerCase();
      $('.type-study').style.setProperty('--pigment',base);
      $('#inkRatio').textContent = ((l + .05) / .05).toFixed(2) + '∶1';
      $('#paperRatio').textContent = (1.05 / (l + .05)).toFixed(2) + '∶1';
      stops.forEach((el,i) => {
        // 预览沿 OKLab 直线混合到白 / 黑，输入色本身保持不变。
        const white = i < pivot;
        const f = Math.abs(i-pivot) / ((white ? pivot : 10-pivot) + .5);
        let hex = base;
        if (i !== pivot) {
          const mix = 'color-mix(in oklab, ' + base + ', ' + (white ? 'white' : 'black') + ' ' + (f*100) + '%)';
          if (ctx && CSS.supports('color',mix)) {
            ctx.fillStyle = mix;
            ctx.fillRect(0,0,1,1);
            hex = tone([...ctx.getImageData(0,0,1,1).data].slice(0,3));
          } else {
            hex = tone(rgb.map(v => Math.round(v * (1-f) + (white ? 255 : 0) * f)));
          }
        }
        el.style.background = hex;
        el.classList.toggle('base', i === pivot);
        el.title = hex;
        el.dataset.hex = hex;
        el.setAttribute('aria-label', '复制' + (i===pivot?'主色':'') + hex);
      });
      note.textContent = '11 档色阶';
    }
    input.oninput = render;
    render();
  }

  function term() {
    // 只读写此示例的内存数据，不执行系统命令或访问主机。
    const hosts = {
      studio:{ files:['index.html','studio.css','app.js'], history:[], port:false, draft:'' },
      notes:{ files:['ideas.md','todo.txt'], history:[], port:false, draft:'' }
    };
    const local = ['cover.webp','hello.txt'];
    const line = $('#line'), screen = $('.screen');
    let current = 'studio', pane = 'terminal';
    const path = () => '/home/' + current;
    function print() {
      $('#cmd label').textContent = current + ' ~ $';
      const lines = hosts[current].history.flatMap(([cmd,reply]) => {
        const row = document.createElement('div'), output = document.createElement('p');
        row.textContent = current + ' ~ $ ' + cmd;
        output.textContent = reply;
        return [row,output];
      });
      screen.replaceChildren(...lines);
      screen.scrollTop = screen.scrollHeight;
    }
    function run(cmd) {
      const state = hosts[current];
      let response;
      switch (cmd) {
        case 'ls': response = state.files.join('   ') || '目录为空'; break;
        case 'pwd': response = path(); break;
        case 'date': response = new Date().toLocaleString('zh-CN'); break;
        case 'clear': state.history.length = 0; print(); return;
        case '': return;
        default: response = '可用的模拟指令有 ls、pwd、date、clear';
      }
      state.history.push([cmd,response]);
      if (state.history.length > 30) state.history.shift();
      print();
    }
    function fileView() {
      const mount = (target, names, to) => {
        const list = names.map(name => {
          const b = document.createElement('button');
          b.textContent = name;
          b.title = (names === local ? '上传 ' : '下载 ') + name;
          b.onclick = () => {
            const exists = to.includes(name);
            if (!exists) to.push(name);
            $('#fileMsg').textContent = name + (exists ? ' 已在目标目录' : ' 已模拟' + (names===local?'上传':'下载'));
            if (!exists) fileView();
          };
          return b;
        });
        $(target).replaceChildren(...list);
      };
      mount('#localFiles',local,hosts[current].files);
      mount('#remoteFiles',hosts[current].files,local);
    }
    function portView() {
      const open = hosts[current].port;
      $('#forward').setAttribute('aria-pressed',open);
      $('#forward').textContent = open ? '已模拟连接 · 关闭' : '模拟开启转发';
    }
    function tab(key) {
      pane = key;
      document.querySelectorAll('[data-pane]').forEach(button => {
        const shown = key === button.dataset.pane;
        button.setAttribute('aria-pressed',shown);
        $('#' + button.dataset.pane).hidden = !shown;
      });
      if (key === 'terminal') print();
      if (key === 'files') {
        $('#fileMsg').textContent = '点文件名，模拟传输到另一侧。';
        fileView();
      }
      if (key === 'tunnel') portView();
    }
    document.querySelectorAll('[data-pane]').forEach(b => b.onclick = () => tab(b.dataset.pane));
    document.querySelectorAll('[data-host]').forEach(b => b.onclick = () => {
      hosts[current].draft = line.value;
      current = b.dataset.host;
      document.querySelectorAll('[data-host]').forEach(el => el.setAttribute('aria-pressed',el===b));
      line.value = hosts[current].draft;
      tab(pane);
      if (!hosts[current].history.length) run('ls');
    });
    document.querySelectorAll('[data-cmd]').forEach(b => b.onclick = () => { tab('terminal'); run(b.dataset.cmd); });
    $('#cmd').onsubmit = e => { e.preventDefault(); run(line.value.trim()); line.value = ''; };
    $('#forward').onclick = () => { hosts[current].port = !hosts[current].port; portView(); };
    run('pwd');
    run('ls');
  }

  function im() {
    const demo = $('.photo-demo'), slider = $('#splitAt'), source = $('.original');
    const preview = $('.processed'), quality = $('#quality'), save = $('#savePhoto'), result = $('#result');
    let loading = 0, revision = 0, original, compressed, size, name, timer;
    const readable = n => n >= 1048576 ? (n/1048576).toFixed(2)+' MB' : (n/1024).toFixed(1)+' KB';
    slider.oninput = () => demo.style.setProperty('--split', slider.value + '%');
    function disable() {
      save.removeAttribute('href');
      save.setAttribute('aria-disabled','true');
    }
    function convert() {
      clearTimeout(timer);
      const request = ++revision;
      disable();
      result.textContent = '压缩中…';
      timer = setTimeout(() => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = original.naturalWidth;
          canvas.height = original.naturalHeight;
          canvas.getContext('2d').drawImage(original,0,0);
          canvas.toBlob(async blob => {
            if (request !== revision) return;
            if (!blob) { result.textContent = '无法编码，请选择另一张图片。'; return; }
            const url = URL.createObjectURL(blob);
            const test = new Image();
            test.src = url;
            try { await test.decode(); } catch {
              URL.revokeObjectURL(url);
              if (request === revision) result.textContent = '无法显示压缩结果。';
              return;
            }
            if (request !== revision) { URL.revokeObjectURL(url); return; }
            if (compressed) URL.revokeObjectURL(compressed);
            compressed = url;
            preview.src = url;
            preview.hidden = false;
            const ext = blob.type.split('/')[1];
            const delta = size ? Math.round(100 * (blob.size / size - 1)) : 0;
            result.textContent = (size ? readable(size) + ' → ' : '') + readable(blob.size) + ' · ' + ext.toUpperCase()
              + (delta ? ' · ' + (delta > 0 ? '增大 ' : '减少 ') + Math.abs(delta) + '%' : '');
            save.href = url;
            save.download = name + '-az.' + ext;
            save.removeAttribute('aria-disabled');
          }, 'image/webp', Number(quality.value)/100);
        } catch {
          result.textContent = '本页无法编码这张图，请选择本机图片重试。';
        }
      },100);
    }
    quality.disabled = true;
    quality.oninput = () => {
      $('.quality output').textContent = quality.value;
      convert();
    };
    async function load(file) {
      if (!file) return;
      if (!['image/png','image/webp','image/jpeg'].includes(file.type)) {
        result.textContent = '试用支持 JPG、PNG 和 WebP 图片。';
        return;
      }
      // 等新图解码成功才替换当前预览，坏图不会让上一张的保存按钮失效。
      const ticket = ++loading;
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      try {
        await img.decode();
        if (ticket !== loading) { URL.revokeObjectURL(url); return; }
        if (img.naturalWidth * img.naturalHeight > 24000000 || Math.max(img.naturalWidth,img.naturalHeight)>8192)
          throw new Error('large');
      } catch (error) {
        URL.revokeObjectURL(url);
        if (ticket !== loading) return;
        result.textContent = error.message === 'large' ? '图片过大，请在完整工具中调整尺寸。' : '无法打开图片，请重新选择。';
        return;
      }
      if (original) URL.revokeObjectURL(original.src);
      original = img;
      source.src = url;
      preview.hidden = true;
      name = (file.name || 'alpenglow').replace(/\.[^.]*$/,'');
      size = file.size;
      quality.disabled = false;
      convert();
    }
    $('#choose').onclick = () => $('#localImage').click();
    $('#localImage').onchange = e => {
      load(e.target.files[0]);
      e.target.value = '';
    };
    demo.ondragover = e => { e.preventDefault(); demo.classList.add('drag'); };
    demo.ondragleave = () => demo.classList.remove('drag');
    demo.ondrop = e => {
      e.preventDefault();
      demo.classList.remove('drag');
      load(e.dataTransfer.files[0]);
    };
    // 与 Az-im 使用同一幅插画，先得到 PNG 静帧，再与用户选图走同一套压缩流程。
    source.decode().then(() => {
      if (loading) return;
      const canvas = document.createElement('canvas');
      canvas.width = source.naturalWidth;
      canvas.height = source.naturalHeight;
      canvas.getContext('2d').drawImage(source, 0, 0);
      canvas.toBlob(blob => {
        if (loading) return;
        if (blob) load(blob);
        else result.textContent = '可选择自己的图片开始试压。';
      }, 'image/png');
    }).catch(() => {
      if (!loading) result.textContent = '可选择自己的图片开始试压。';
    });
  }

  const init = { chain, design, term, im };
  init[document.body.dataset.p]?.();
})();

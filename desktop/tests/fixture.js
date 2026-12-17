// Exercise the production controller, two real viewer documents and one
// synthetic video track. Never request a tab, microphone or real account.
(async () => {
  const report = document.createElement('output')
  report.style.cssText = 'display:block;padding:12px;font-weight:bold;white-space:pre-wrap'
  document.body.prepend(report)
  const errors = []
  let checks = 0, reads = 0, picks = 0
  const check = (ok, message) => {
    if (!ok) throw Error(message)
    report.textContent = ++checks + ' · ' + message
  }
  async function until(predicate, label, timeout=10000) {
    const end = Date.now()+timeout
    while (!predicate() && Date.now()<end) await new Promise(r=>setTimeout(r,50))
    check(predicate(),label + (errors.length ? ' ' + errors.join(' ') : ''))
  }
  const get = id => document.getElementById(id)
  function openViewer(mode) {
    get('sexy-view').value = mode
    get('open-sexy').click()
  }
  const frames = {}
  // Use frames to exercise postMessage and the same-origin window contract
  // without requiring popup permissions in automated browsers.
  window.open = (url,name) => {
    const id = url.startsWith('/mobile') ? 'mobile' : 'pc'
    const frame = document.createElement('iframe')
    frame.title = id
    frame.width = id === 'mobile' ? 430 : 960
    frame.height = id === 'mobile' ? 842 : 640
    frame.src = url
    frames[id] = frame
    document.body.append(frame)
    frame.onload = () => frame.contentWindow.addEventListener('error',e=>errors.push(e.message))
    return frame.contentWindow
  }
  const canvas = document.createElement('canvas')
  const still = new Image()
  still.src = '/assets/table/studio-c06.jpg'
  await still.decode()
  canvas.width = still.naturalWidth
  canvas.height = still.naturalHeight + 170
  const context = canvas.getContext('2d')
  function draw() {
    context.fillStyle = '#222'
    context.fillRect(0,0,canvas.width,canvas.height)
    context.drawImage(still,0,0)
    context.fillStyle = 'white'
    context.fillText(String(Date.now()),100,76)
  }
  draw()
  const tick = setInterval(draw,60)
  let raw, source
  const id = 'a'.repeat(32)+'.'+crypto.randomUUID()
  const pools = '10-1M|2.2M;2149;82%|498.3K;754;18%|61.7K;274;'
  function snapshot(table, seconds, round = 41, stats = pools, covered = false, mask = 255, tie = false) {
    const result = seconds ? null : covered ? [null,[0,'?','?',null],[0,'?','?',null]] :
      tie ? ['T',[9,'h09','c10',null],[9,'s09','d10',null]] :
      ['P',[9,'h09','c10',null],[5,'s07','d08',null]]
    raw = JSON.stringify(['baccarat-dom/8',id,Date.now(),true,seconds,seconds===1 ? Date.now() : null,
      '90','i0','90','BB..........','B0' + '.'.repeat(28),result,'a23.b17.c1.d41',seconds || covered ? 0 : tie ? 4 : 1,
      255,seconds ? mask : 0,false,'Baccarat '+table,'Trò chơi 26322 / '+round,[1,'message_lose','LOSE -500'],stats])
    source?.dispatchEvent(new Event('capturehandlechange'))
  }
  window.chooseStudioTab = async () => {
    picks++
    const stream = canvas.captureStream(20)
    source = stream.getVideoTracks()[0]
    source.getCaptureHandle = () => {reads++; return {handle:raw}}
    return stream
  }
  const child = id => frames[id].contentWindow
  const element = (id,selector) => child(id).document.querySelector(selector)
  const mobile = selector=>element('mobile',selector)
  const pc = selector=>element('pc',selector)
  const adjust = (axis, value) => {
    const control = get('mobile-' + axis)
    control.value = value
    control.dispatchEvent(new Event('input'))
  }
  const preview = get('mobile-preview')
  const key = 'baccarat.mobile-framing.v1'
  const mobileWidth = () => parseFloat(mobile('.mt-studio').style.getPropertyValue('--stream-width'))
  const mobileTop = () => parseFloat(mobile('.mt-studio').style.getPropertyValue('--stream-top'))
  const pcFrame = () => JSON.stringify(pc('video').getBoundingClientRect())
  try {
    if (location.origin !== 'http://127.0.0.1:8183') throw Error('Use only the isolated test origin')
    await BaccaratWallet.change(account => {account.balance=39750; account.tickets=[]; return true})
    check(get('viewers').hidden && get('mobile-framing').hidden && get('wallet-views').children.length===2,'Hai nút mở màn hình trước khi phát')
    get('delay').value = 0
    snapshot('C08',12)
    get('play').click()
    await until(()=>!get('viewers').hidden,'Hiện lựa chọn cửa sổ Sexy khi phát')
    check(!get('mobile-framing').hidden && preview.hidden && get('mobile-zoom').disabled,'Chờ mở bản mobile')
    get('mobile-auto').click()
    openViewer('mobile')
    openViewer('pc')
    await until(()=>['pc','mobile'].every(k=>child(k).baccaratPlayback?.domConnected),'Cả hai bản nối cùng nguồn')
    check(picks===1 && reads===1,'Một lần chọn và đọc DOM')
    const rack = [...pc('#chip-rack').querySelectorAll('.desk-chip')]
    check(rack.map(button=>button.textContent).join(',')==='1K,2K,5K,10K,50K' &&
      pc('#chip-rack [aria-pressed=true]')===rack[1],'PC có năm mệnh giá và chọn sẵn 2K')
    check(mobile('.mt-info b').textContent.includes('C08') && pc('#desk-name').textContent.includes('C08'),'Đúng mã bàn C08')
    check(mobile('.mt-clock strong').textContent==='12' && pc('#desk-clock').textContent==='12','Đồng hồ trùng nhau')
    check(!mobile('.mt-zone').disabled && mobile('.mt-mode').hidden && !mobile('.mt-rack').inert,'Mở chip theo DOM')
    check(mobile('.mt-info span:last-child').textContent==='10-1M' && mobile('[data-zone="0"] .mt-share').textContent==='82%' &&
      mobile('[data-zone="1"] .mt-totals i').textContent==='498.3K' && mobile('[data-zone="2"] .mt-totals i+i').textContent==='274','Có giới hạn, tiền, người và phần trăm')
    check(mobile('[data-road=big] g') && pc('#big-grid g'),'Có cầu ở cả hai cửa sổ')
    check(!pc('#gameMessage').textContent.includes('LOSE') && !mobile('.mt-notice').textContent.includes('LOSE'),'Bỏ qua thông báo riêng')
    await until(()=>mobile('video').videoWidth && pc('video').videoWidth,'Video vào cả hai cửa sổ')
    await until(()=>mobileWidth()>200 && !preview.hidden,'Căn cận cảnh mặt bàn và xem trước')
    if (location.hash === '#framing') {
      report.textContent='Xem thử căn hình'
      get('mobile-framing').scrollIntoView()
      return
    }
    const original = {width:mobileWidth(),top:mobileTop(),pc:pcFrame(),source:mobile('video').srcObject}
    const previewRect = preview.getBoundingClientRect()
    check(Math.abs(previewRect.width/previewRect.height-430/298)<.01,'Tỷ lệ khung xem trước khớp Mobile')
    check(get('framing-mode').textContent==='Tự động' && !get('mobile-zoom').disabled,'Tự động khi chưa chỉnh tay')
    const edge = () => parseFloat(mobile('.mt-studio').style.getPropertyValue('--felt-end'))
    const originalEdge = edge()
    adjust('x',25)
    check(originalEdge<100 && edge()===originalEdge,'Dịch ngang giữ lớp chuyển màu ở mép bàn')
    adjust('zoom',300)
    adjust('x',25)
    adjust('y',-30)
    const manual = {width:mobileWidth(),top:mobileTop(),left:mobile('video').style.left}
    check(manual.width>original.width && manual.top<0 && parseFloat(manual.left)>50,'Phóng to và dịch hình')
    check(pcFrame()===original.pc && mobile('video').srcObject===original.source && picks===1 && reads===1,'Căn Mobile giữ nguyên PC, video và DOM')
    check(get('framing-mode').textContent==='Thủ công' && localStorage.getItem(key)===JSON.stringify({zoom:300,x:25,y:-30}),'Ghi nhớ ba thông số')
    get('mobile-center').click()
    check(mobile('video').style.left==='50%' && mobileWidth()===manual.width && mobileTop()>manual.top,'Căn giữa giữ thu phóng')
    adjust('zoom',100)
    check(get('mobile-y').disabled || get('mobile-x').disabled,'Vừa khung chặn trục hết biên')
    get('mobile-auto').click()
    check(!localStorage.getItem(key),'Căn tự động xóa cấu hình tay')
    check(mobileWidth()===original.width && mobileTop()===original.top,
      'Khôi phục mặt bàn ' + [original.width,original.top,mobileWidth(),mobileTop()].join(' / '))
    adjust('zoom',300)
    adjust('x',25)
    adjust('y',-30)
    const cash = () => mobile('.mt-wallet span').textContent
    const zone = mobile('[data-zone="0"]')
    const cmd = name => mobile('[data-cmd="'+name+'"]').click()
    const chip = value => mobile('[data-chip="'+value+'"]')
    const pcZone = name => pc('.bet-zone[data-zone="'+name+'"]')
    if (location.hash === '#delay30') {
      get('delay').value = 30000
      get('delay').dispatchEvent(new Event('input'))
      const started = performance.now()
      snapshot('C05',0,44)
      await new Promise(r=>setTimeout(r,1200))
      snapshot('C05',12,44)
      check(zone.disabled && !mobile('.mt-info b').textContent.includes('C05'),'Chưa phát sớm DOM 30 giây')
      report.textContent = 'Đang kiểm tra trễ 30 giây'
      await until(()=>mobile('.mt-info b').textContent.includes('C05') && !mobile('.mt-result').hidden,
        'Đúng gói lật bài sau trễ',38000)
      check(performance.now()-started >= 29700 && zone.disabled,'Đã chờ đủ 30 giây')
      await until(()=>!zone.disabled && !pcZone('player').disabled && mobile('.mt-clock strong').textContent === '12',
        'Hai bàn mở lại theo hình trễ')
      chip(5000).click()
      zone.click()
      await until(()=>get('amount').value==='34,750.00' && cash()==='34,750.00','Tự xác nhận ở hình trễ')
      get('stop').click()
      await until(()=>get('amount').value==='39,750.00','Hoàn chip khi dừng phát')
      report.textContent='PASS · 30s · '+checks+' checks'
      return
    }
    chip(5000).click()
    check(chip(5000).getAttribute('aria-pressed')==='true' && cash()==='39,750.00','Chọn mệnh giá chưa trừ chip')
    chip(2000).click()
    zone.click()
    await until(()=>zone.querySelector('.mt-stake').textContent==='2,000' && get('amount').value==='37,750.00',
      'Chạm ô một lần tự xác nhận và trừ một lần trong ví chung')
    check(!zone.querySelector('.mt-added').textContent && mobile('[data-cmd="confirm"]').disabled &&
      mobile('[data-cmd="cancel"]').disabled,'Giữ nút cũ và không còn chip chờ')
    mobile('[data-zone="1"]').click()
    check(mobile('.mt-notice.opposite') && cash()==='37,750.00','Chặn cược đối nghịch')
    snapshot('C08',11,41,pools.replace('2149','2150'))
    check(zone.querySelector('.mt-totals i+i').textContent==='2150' && cash()==='37,750.00','Thay số người giữ nguyên chip')
    check(pc('.player .zone-meta span+span').textContent==='2150' && pc('.banker .zone-share small').textContent==='18%','PC và mobile có cùng số liệu')
    if (location.hash === '#view' || location.hash === '#reveal') {
      if (location.hash === '#reveal') {
        snapshot('C08',0,42,pools,true)
      }
      document.body.style.overflow = 'hidden'
      frames.mobile.style.cssText='position:fixed;inset:0;z-index:10;border:0'
      report.textContent='Xem bàn đang phát'
      return
    }
    snapshot('C08',0)
    const hands = [...mobile('.mt-result').querySelectorAll('.mt-hand')]
    const delays = hand => [...hand.querySelectorAll('.mt-card-rotor')]
      .map(rotor => child('mobile').getComputedStyle(rotor).animationDelay).join(',')
    check(hands.length === 2 && hands.every(hand => delays(hand) === '0s,0.1s'),
      'Hai bên lật cùng nhịp, các lá mới trong mỗi tay cách nhau 100 ms')
    await until(()=>cash()==='41,750.00' && get('amount').value==='41,750.00','Trả thưởng trong ví chung')
    snapshot('C08',0)
    check(zone.disabled && !mobile('.mt-rack').inert && cash()==='41,750.00','Khóa ô khi mở bài, không trả hai lần')
    check(mobile('.mt-card.turn .mt-card-rotor .mt-card-face') && mobile('.mt-card.turn .mt-card-back'),
      'Lật hai mặt khi nhận thẳng lá đã mở')
    snapshot('C08',10,42)
    cmd('repeat')
    await until(()=>get('amount').value==='39,750.00' && zone.querySelector('.mt-stake').textContent==='2,000',
      'Lặp lại tự xác nhận ở ván mới')
    const first = frames.mobile
    openViewer('mobile')
    check(frames.mobile === first && picks===1,'Dùng lại cửa sổ đã mở')
    get('delay').value = 300
    get('delay').dispatchEvent(new Event('input'))
    snapshot('C05',0)
    check(!mobile('.mt-info b').textContent.includes('C05'),'Không hiện sớm khi có trễ')
    await until(()=>mobile('.mt-info b').textContent.includes('C05') && pc('#desk-name').textContent.includes('C05'),'Cùng đổi bàn theo hình trễ')
    await until(()=>get('amount').value==='41,750.00','Đổi bàn hoàn chip đã tự xác nhận khi chưa có kết quả')
    check(!mobile('.mt-studio canvas').hidden && mobile('.mt-studio canvas').style.left===manual.left &&
      mobileWidth()===manual.width && mobileTop()===manual.top,'Canvas trễ giữ đúng vị trí đã căn')
    check(reads===6 && mobile('.mt-card') && !mobile('.mt-result').hidden,'Đọc mỗi bản tin đúng một lần và mở bài')
    get('delay').value = 0
    get('delay').dispatchEvent(new Event('input'))
    const firstDocument = frames.mobile.contentDocument
    child('mobile').location.reload()
    await until(()=>frames.mobile.contentWindow.baccaratPlayback?.domConnected && frames.mobile.contentDocument !== firstDocument,'Tải lại nhận đúng DOM')
    await until(()=>mobileWidth()===manual.width && mobile('video').style.left===manual.left && mobileTop()===manual.top,'Tải lại giữ đúng khung Mobile')
    frames.mobile.remove()
    await until(()=>preview.hidden && get('mobile-zoom').disabled,'Đóng Mobile dọn khung xem trước')
    snapshot('C07',8)
    check(source.readyState==='live' && pc('#desk-clock').textContent==='8','Đóng mobile vẫn chạy PC')
    openViewer('mobile')
    await until(()=>child('mobile').baccaratPlayback?.domConnected && mobile('.mt-clock strong').textContent==='8','Mở lại mobile nhận ngay trạng thái mới')
    await until(()=>!preview.hidden && mobileWidth()===manual.width && mobile('video').style.left===manual.left,'Mở lại khôi phục vị trí ngang và zoom')
    check(picks===1 && reads===7,'Không chọn lại nguồn sau khi mở lại')
    snapshot('C07',1)
    await until(()=>mobile('.mt-zone').disabled && pc('#desk-clock').textContent.includes('Mở'),'Khóa sau giây cuối kể cả khi thiếu gói kế tiếp')
    check(mobileWidth()===manual.width && mobileTop()===manual.top && pcFrame()===original.pc,'Lấy mẫu tự động không ghi đè căn tay')
    snapshot('C07',2,42)
    mobile('[data-zone="1"]').click()
    await until(()=>get('amount').value==='39,750.00' && !pcZone('player').disabled,'Tự xác nhận khi còn hai giây')
    await until(()=>mobile('.mt-zone').disabled && pcZone('player').disabled && cash()==='39,750.00',
      'Mất nhịp đếm cuối thì cả hai bàn khóa và giữ chip đã xác nhận',4500)
    check(mobile('.mt-result').hidden && get('amount').value==='39,750.00',
      'Hết giờ không tự tạo kết quả hoặc trừ thêm')
    snapshot('C07',14,42)
    const oldDoc = frames.mobile.contentDocument
    child('mobile').location.reload()
    await until(()=>frames.mobile.contentDocument !== oldDoc && mobile('[data-zone="1"] .mt-stake')?.textContent==='2,000','Khôi phục chip sau khi tải lại giữa ván')
    snapshot('C07',0,42)
    await until(()=>mobile('.mt-notice.loss') && cash()==='39,750.00','Thua không trừ thêm')
    snapshot('C07',12,43)
    mobile('[data-zone="2"]').click()
    cmd('confirm')
    await until(()=>get('amount').value==='37,750.00','Xác nhận ở ô Hòa')
    snapshot('C03',13,44)
    await until(()=>get('amount').value==='39,750.00','Đổi bàn khi chưa có kết quả hoàn chip')
    raw = ''
    source.dispatchEvent(new Event('capturehandlechange'))
    check(mobile('.mt-zone').disabled && !mobile('video').hidden,'Không cược khi thiếu DOM, vẫn chạy hình')
    const oldSource = source
    snapshot('C03',0,45)
    snapshot('C03',12,45)
    check(!pcZone('player').disabled && !mobile('[data-zone="0"]').disabled,'Mã ván mới đến trước khi tắt kết quả cũ')
    snapshot('C03',0,45,pools,true)
    check(mobile('[data-zone="0"]').disabled && pcZone('player').disabled,'Tạm đóng theo DOM')
    snapshot('C03',10,45,pools,false,5)
    check(!mobile('[data-zone="0"]').disabled && !pcZone('player').disabled &&
      mobile('[data-zone="1"]').disabled && pcZone('banker').disabled,'Cả hai bản mở lại đúng từng ô')
    snapshot('C03',9,45,pools,false,0)
    chip(5000).click()
    check(chip(5000).getAttribute('aria-pressed')==='true' && mobile('[data-zone="0"]').disabled,
      'Vẫn đổi chip khi không có ô nào đang mở')
    snapshot('C03',8,45)
    pcZone('player').click()
    mobile('[data-zone="0"]').click()
    await until(()=>get('amount').value==='32,750.00' && cash()==='32,750.00','Dùng một ví, mỗi phiếu trừ đúng một lần')
    check(pc('#desk-confirm').disabled && pc('#desk-cancel').disabled &&
      mobile('[data-zone="0"] use').getAttribute('href')==='#mt-disc-5000','Giữ nút PC và đúng mặt chip 5K')
    snapshot('C03',0,45)
    await until(()=>get('amount').value==='46,750.00' && cash()==='46,750.00','Cả hai phiếu được trả đúng một lần')
    snapshot('C03',0,45)
    snapshot('C03',5,45)
    check(pcZone('player').disabled && mobile('[data-zone="0"]').disabled,'Không cược lại ván đã trả')
    function payoutVisible(label,pcAmount,mobileAmount) {
      const banner = pc('#gameMessage.message_win:not([hidden])')
      const notice = mobile('.mt-notice.win:not([hidden])')
      return banner?.querySelector('p')?.textContent === pcAmount &&
        (label === 'Hòa' ? banner.querySelector('span')?.textContent === 'HÒA' :
          !banner.querySelector('span') && !banner.classList.contains('message_refund')) &&
        child('pc').getComputedStyle(banner).backgroundImage.includes('message_bg_win.png') &&
        notice?.querySelector('img:not([hidden])')?.naturalWidth > 0 &&
        notice.querySelector('span:first-of-type').textContent === label &&
        notice.querySelector('.mt-notice-amount').textContent === mobileAmount
    }
    for (const [round,side,zone] of [[46,'player',1],[47,'banker',0]]) {
      const target = mobile('[data-zone="'+zone+'"]')
      snapshot('C03',12,round)
      await until(()=>!pcZone(side).disabled && !target.disabled,'Mở ván mới trên hai bàn')
      pcZone(side).click()
      target.click()
      await until(()=>get('amount').value==='39,750.00' && cash()==='39,750.00','Trừ đúng 2,000 và 5,000 chip')
      snapshot('C03',0,round,pools,false,255,true)
      await until(()=>payoutVisible('Hòa','+0.00','+0.00') && get('amount').value==='46,750.00' &&
        cash()==='46,750.00','Hoàn đủ chip và dùng mẫu thắng để báo Hòa +0.00 trên hai bàn')
      if (round === 46) await window.capturePayout?.('tie')
      snapshot('C03',0,round,pools,false,255,true)
      check(pcZone(side).disabled && target.disabled && cash()==='46,750.00','Không hoàn chip lần hai')
    }
    for (const [round,withMain,debited,paid] of [
      [48,true,'32,750.00','102,750.00'], [49,false,'95,750.00','158,750.00']
    ]) {
      snapshot('C03',12,round)
      if (withMain) {
        pcZone('banker').click()
        mobile('[data-zone="0"]').click()
      }
      pcZone('tie').click()
      mobile('[data-zone="2"]').click()
      await until(()=>get('amount').value===debited,'Xác nhận chip ở ô Hòa')
      snapshot('C03',0,round,pools,false,255,true)
      await until(()=>get('amount').value===paid && cash()===paid && payoutVisible('Thắng','+16,000.00','+40,000.00'),
        'Trúng ô Hòa báo thắng 1:8 kể cả khi đặt kèm cửa chính')
      if (withMain) await window.capturePayout?.('win')
    }
    snapshot('C03',12,50)
    pcZone('player').click()
    pcZone('player').click()
    mobile('[data-zone="0"]').click()
    chip(2000).click()
    mobile('[data-zone="0"]').click()
    mobile('[data-zone="0"]').click()
    await until(()=>get('amount').value==='145,750.00' &&
      pcZone('player').querySelector('.wager-sum').textContent==='4,000' &&
      mobile('[data-zone="0"] .mt-stake').textContent==='9,000','Bấm liên tiếp giữ đủ từng mệnh giá')
    pc('#desk-repeat').click()
    cmd('repeat')
    await until(()=>get('amount').value==='132,750.00' && cash()==='132,750.00' &&
      pcZone('player').querySelector('.wager-sum').textContent==='8,000' &&
      mobile('[data-zone="0"] .mt-stake').textContent==='18,000','X2 tự xác nhận một lần trên mỗi bàn')
    snapshot('C03',0,50,pools,false,255,true)
    await until(()=>get('amount').value==='158,750.00' && cash()==='158,750.00','Hoàn đủ các lần đặt và X2')
    snapshot('C07',8)
    get('play').click()
    await until(()=>oldSource.readyState==='ended' && child('mobile').baccaratPlayback?.domConnected && child('pc').baccaratPlayback?.domConnected,'Đổi nguồn ở cả hai cửa sổ')
    await until(()=>mobileWidth()===manual.width && mobileTop()===manual.top,'Đổi nguồn vẫn giữ thiết lập tay')
    get('mobile-auto').click()
    source.dispatchEvent(new Event('ended'))
    check(get('viewers').hidden && !child('mobile').baccaratPlayback.hasSource && !child('pc').baccaratPlayback.hasSource,'Mất luồng giải phóng hai cửa sổ')
    get('play').click()
    await until(()=>!get('viewers').hidden,'Có thể phát lại')
    get('stop').click()
    check(get('viewers').hidden && get('mobile-framing').hidden && preview.hidden && source.readyState==='ended' && ['pc','mobile'].every(k=>!child(k).baccaratPlayback.hasSource),'Dừng dọn xem trước và giải phóng cả ba luồng hình')
    check(errors.length===0,'Không xảy ra lỗi '+errors.join(' '))
    report.textContent='PASS · '+checks+' checks'
  } catch(error) {
    report.textContent='FAIL · '+checks+' · '+error.message+' · '+errors.join(' ')
  } finally {
    clearInterval(tick)
  }
})()

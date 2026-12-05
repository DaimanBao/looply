const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

/** Bổ sung kiểm chứng UX trên luồng Chat thật; chỉ dùng dữ liệu và server của fixture test. */
module.exports = async function chatUi({
  page,
  ownerPage,
  fixture,
  contact,
  owner,
  conversationId,
  chatRealtime,
  passed,
  artifacts,
}) {
  const ownerSession = await fixture.db.$transaction((tx) => fixture.sessions.create(owner, tx));
  const ownerPrincipal = await fixture.sessions.authenticate(ownerSession.accessToken);
  const contactSession = await fixture.db.$transaction((tx) =>
    fixture.sessions.create(contact, tx),
  );
  const contactPrincipal = await fixture.sessions.authenticate(contactSession.accessToken);

  /** Đo giao diện và chụp screenshot cùng breakpoint; không đọc token hoặc thông tin liên hệ. */
  async function screenshot(width, suffix) {
    await page.send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: width < 720,
    });
    await page.wait(
      'document.querySelector(".composer")?.getBoundingClientRect().bottom <= innerHeight',
      'composer inside viewport',
    );
    await page.wait(
      `!document.querySelector('.conversation-loading')`,
      'conversation content settled',
    );
    if (await page.evaluate(`!!document.querySelector('.transaction-card')`))
      await page.wait(
        `document.querySelector('.transaction-card img')?.naturalWidth > 0`,
        'snapshot image loaded',
      );
    await page.wait(
      `(()=>{const e=document.querySelector('.messages');return e.scrollHeight-e.scrollTop-e.clientHeight<96})()`,
      'latest remains visible after images and viewport resize',
    );
    assert.equal(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
    const metrics = await page.evaluate(
      `(()=>{const inbox=document.querySelector('.inbox-panel').getBoundingClientRect();const active=document.querySelector('.conversation-panel').getBoundingClientRect();return {inbox:inbox.width,active:active.width,body:document.documentElement.scrollHeight,height:innerHeight}})()`,
    );
    if (width > 720)
      assert.ok(
        metrics.inbox > 250 && metrics.active > metrics.inbox,
        'Desktop must have two columns',
      );
    else assert.equal(metrics.inbox, 0, 'Mobile selected conversation hides Inbox');
    assert.ok(metrics.body <= metrics.height + 1, 'Chat scrolls inside panels, not body');
    const shot = await page.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(
      path.join(artifacts, `chat-ui-${suffix}-${width}.png`),
      Buffer.from(shot.data, 'base64'),
    );
  }

  try {
    for (const width of [1440, 900, 390]) await screenshot(width, 'conversation');
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const sidebar = await page.evaluate(
      `document.querySelector('app-inbox input[type=search]') !== null`,
    );
    assert.equal(sidebar, true);
    await page.fill('app-inbox input[type=search]', 'khong-co-hoi-thoai-nay');
    await page.wait(
      `document.querySelector('.inbox-empty')?.textContent.includes('Không tìm thấy')`,
      'local Inbox search empty',
    );
    await page.fill('app-inbox input[type=search]', '');
    await page.wait(
      `!!document.querySelector('.conversation-row.selected')`,
      'selected conversation',
    );
    passed(
      'Chat desktop/tablet/mobile has independent panels, selected row, local search and composer inside viewport',
    );

    await page.fill('#chat-content', 'Tin gửi bằng Enter 😀');
    await page.evaluate(
      `document.querySelector('#chat-content').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))`,
    );
    await page.wait(
      `document.querySelector('.messages')?.textContent.includes('Tin gửi bằng Enter 😀') && !document.querySelector('#chat-content').value`,
      'Enter sends',
    );
    await page.fill('#chat-content', 'Bản nháp còn nguyên');
    await page.evaluate(
      `document.querySelector('#chat-content').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',shiftKey:true,bubbles:true,cancelable:true}))`,
    );
    assert.equal(
      await page.evaluate(`document.querySelector('#chat-content').value`),
      'Bản nháp còn nguyên',
    );
    await page.fill('#chat-content', '');
    passed('Enter sends Unicode text; Shift+Enter keeps the composer draft without submitting');

    for (let index = 0; index < 55; index++)
      await fixture.chat.messages.send(ownerPrincipal, conversationId, {
        requestId: randomUUID(),
        content: `Lịch sử kiểm thử ${index}`,
      });
    await page.wait(
      `document.querySelector('.messages')?.textContent.includes('Lịch sử kiểm thử 54')`,
      'realtime history burst',
    );
    await page.navigate(
      `/chat/${conversationId}`,
      `document.querySelector('.messages')?.textContent.includes('Lịch sử kiểm thử 54') && !!document.querySelector('.older-button')`,
    );
    await page.wait(
      `(() => {
        const viewport = document.querySelector('.messages');
        return viewport.scrollHeight - viewport.clientHeight > 240 &&
          viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 96;
      })()`,
      'latest history viewport is ready',
    );
    // Đo geometry hiện tại trước khi cuộn lên để resize sau reload không bị hiểu nhầm là thao tác đọc lịch sử.
    await page.evaluate(`(() => {
      const viewport = document.querySelector('.messages');
      viewport.dispatchEvent(new Event('scroll'));
      viewport.scrollTop = 120;
      viewport.dispatchEvent(new Event('scroll'));
    })()`);
    await page.wait(
      `(() => {
        const viewport = document.querySelector('.messages');
        return viewport.scrollTop >= 24 &&
          viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight >= 96;
      })()`,
      'reader moved away from the latest message',
    );
    const oldTop = await page.evaluate(`document.querySelector('.messages').scrollTop`);
    await fixture.chat.messages.send(ownerPrincipal, conversationId, {
      requestId: randomUUID(),
      content: 'Tin mới khi đang đọc lịch sử',
    });
    await page.wait(`!!document.querySelector('.new-messages')`, 'new-message indicator');
    assert.ok(
      Math.abs((await page.evaluate(`document.querySelector('.messages').scrollTop`)) - oldTop) < 6,
      'Receiving does not force scroll',
    );
    // Chờ Chrome phát xong sự kiện cuộn xuống cuối trước khi cuộn ngược lên để tải trang cũ.
    await page.evaluate(
      `(() => {
        const viewport = document.querySelector('.messages');
        // Đánh dấu trên viewport của hội thoại đang kiểm tra.
        viewport.addEventListener('scrollend', () => {
          viewport.dataset.e2eLatestScrollEnded = 'true';
        }, { once: true });
      })()`,
    );
    await page.click('↓ Tin nhắn mới');
    await page.wait(
      `(() => {
        const viewport = document.querySelector('.messages');
        return viewport.dataset.e2eLatestScrollEnded === 'true' &&
          viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 96;
      })()`,
      'return to latest and finish scrolling',
    );
    const before = await page.evaluate(
      `(()=>{const v=document.querySelector('.messages');const e=v.querySelector('.message');return {id:e.id,count:v.querySelectorAll('.message').length}})()`,
    );
    await page.evaluate(`document.querySelector('.messages').scrollTop = 0`);
    await page.wait(
      `document.querySelectorAll('.messages .message').length > ${before.count}`,
      'older page prepended',
    );
    assert.ok(
      await page.evaluate(
        `(()=>{const v=document.querySelector('.messages');const e=document.getElementById(${JSON.stringify(before.id)});return Math.abs(e.getBoundingClientRect().top-v.getBoundingClientRect().top)<150})()`,
      ),
      'Prepend preserves visible anchor',
    );
    passed(
      'Realtime burst deduplicates, respects old-history reading and cursor prepend preserves scroll position',
    );

    let refreshAttempts = 0;
    let interceptionError;
    /** Chỉ trả 429 cho lượt refresh đầu của tab kiểm thử. Lượt sau gọi API fixture thật. */
    function interceptRefresh(event) {
      if (event.method !== 'Fetch.requestPaused') return;
      const { requestId } = event.params;
      const response =
        ++refreshAttempts === 1
          ? page.send('Fetch.fulfillRequest', {
              requestId,
              responseCode: 429,
              responseHeaders: [{ name: 'Retry-After', value: '2' }],
            })
          : page.send('Fetch.continueRequest', { requestId });
      void response.catch((error) => {
        interceptionError = error;
      });
    }
    await page.fill('#chat-content', 'Bản nháp khi mất kết nối');
    page.listeners.push(interceptRefresh);
    await page.send('Fetch.enable', {
      patterns: [{ urlPattern: '*/api/auth/refresh' }],
    });
    try {
      chatRealtime.io.of('/chat').disconnectSockets(true);
      await page.wait(
        `document.querySelector('.chat-feedback')?.textContent.includes('Chat đang chờ kết nối lại.')`,
        '429 recovery is waiting with the conversation still open',
      );
      assert.equal(refreshAttempts, 1);
      assert.equal(await page.evaluate(`location.pathname === '/chat/${conversationId}'`), true);
      await page.wait(
        `document.querySelector('.chat-header')?.textContent.includes('Đã kết nối Chat')`,
        'authenticated reconnect after rate limiting',
      );
      assert.ifError(interceptionError);
      assert.equal(refreshAttempts, 2);
      await fixture.chat.messages.send(ownerPrincipal, conversationId, {
        requestId: randomUUID(),
        content: 'Tin realtime sau khi chờ quota',
      });
      await page.wait(
        `document.querySelector('.messages')?.textContent.includes('Tin realtime sau khi chờ quota')`,
        'real Socket.IO invalidation after recovery',
      );
      assert.equal(
        await page.evaluate(`document.querySelector('#chat-content').value`),
        'Bản nháp khi mất kết nối',
      );
      await page.fill('#chat-content', '');
    } finally {
      page.listeners.splice(page.listeners.indexOf(interceptRefresh), 1);
      await page.send('Fetch.disable');
    }
    passed(
      'Server disconnect and one refresh 429 recover Socket.IO, receive an invalidation and preserve the draft',
    );

    const direct = await fixture.chat.conversations.create(contactPrincipal, {
      type: 'DIRECT',
      userId: owner.id,
    });
    await page.click('Hội thoại tự do');
    await page.wait(
      `!!document.querySelector('.conversation-row a[href="/chat/${direct.id}"]')`,
      'DIRECT inbox group',
    );
    await page.evaluate(
      `document.querySelector('.conversation-row a[href="/chat/${direct.id}"]').click()`,
    );
    await page.wait(
      `location.pathname === '/chat/${direct.id}' && !!document.querySelector('#chat-content') && !document.querySelector('.chat-context')`,
      'DIRECT navigation without listing',
    );
    assert.equal(
      await page.evaluate(`!!document.querySelector('.conversation-row.selected')`),
      true,
    );
    await page.click('Ẩn hội thoại');
    await page.wait(`document.querySelector('dialog')?.open`, 'hide confirmation dialog');
    await page.evaluate(`document.querySelector('dialog').dispatchEvent(new Event('cancel'))`);
    await page.wait(`!document.querySelector('dialog').open`, 'cancel hide');
    await page.click('Ẩn hội thoại');
    await page.click('Xác nhận ẩn');
    await page.wait(
      `location.pathname === '/chat' && !document.querySelector('.conversation-row a[href="/chat/${direct.id}"]')`,
      'hide own Inbox',
    );
    const hidden = await fixture.db.conversationParticipant.findUniqueOrThrow({
      where: { conversationId_userId: { conversationId: direct.id, userId: contact.id } },
    });
    assert.ok(hidden.hiddenAt);
    await fixture.chat.messages.send(ownerPrincipal, direct.id, {
      requestId: randomUUID(),
      content: 'Khôi phục hội thoại đã ẩn',
    });
    await page.wait(
      `!!document.querySelector('.conversation-row .unread-badge')`,
      'unread restored row',
    );
    await page.evaluate(
      `document.querySelector('.conversation-row a[href="/chat/${direct.id}"]').click()`,
    );
    await page.wait(
      `document.querySelector('.messages')?.textContent.includes('Khôi phục hội thoại đã ẩn')`,
      'open restored history',
    );
    await screenshot(390, 'direct');
    await page.evaluate(`document.querySelector('.back-button').click()`);
    await page.wait(
      `location.pathname === '/chat' && document.querySelector('.inbox-panel').getBoundingClientRect().width > 0`,
      'mobile back to Inbox',
    );
    const shot = await page.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(
      path.join(artifacts, 'chat-ui-inbox-390.png'),
      Buffer.from(shot.data, 'base64'),
    );
    passed(
      'DIRECT navigation, hide/cancel/restore, unread and mobile back preserve existing Chat rules',
    );
    await page.navigate(`/chat/${conversationId}`, `!!document.querySelector('#chat-content')`);
  } catch (error) {
    try {
      const shot = await page.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(
        path.join(artifacts, 'chat-ui-failure.png'),
        Buffer.from(shot.data, 'base64'),
      );
    } catch {
      // Khi Chrome đã đóng, vẫn báo assertion gốc ở caller.
      console.error('Could not capture Chat failure screenshot');
    }
    throw error;
  }
};

// popup.js — tells whether the active tab is a Flow project (where the panel appears).
chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (!/^https:\/\/flow\.google\.com\/project\//.test(tab?.url || '')) return;
    document.getElementById('info').textContent = 'Bảng “Flow Batch” đang chạy ở góc phải trang này.';
    document.getElementById('open').hidden = true;
});
document.getElementById('open').onclick = () => chrome.tabs.create({ url: 'https://flow.google.com/' });

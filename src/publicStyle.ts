// Look of the public pages behind a WhatsApp link (payment notice, group list, pictures).
// Shared by the share function and the demo, so what is previewed is what gets published.

export const FONT =
  '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
  '<link href="https://fonts.googleapis.com/css2?family=Unbounded:wght@600;800&family=Inter:wght@500;700;800&display=swap" rel="stylesheet">';

const TITLE = "font-family:Unbounded,'Arial Black',sans-serif";

export const STYLE =
  '*{box-sizing:border-box}html{scroll-behavior:smooth}' +
  'body{margin:0;padding:16px;background:#F7F5EF;color:#171717;font:500 16px/1.5 Inter,Segoe UI,system-ui,sans-serif}' +
  'main{max-width:480px;margin:0 auto;display:grid;gap:16px}p{margin:0}' +
  `h1{margin:0;${TITLE};font-size:28px;line-height:1.15;font-weight:800;letter-spacing:-.02em;overflow-wrap:break-word}` +
  `h2{margin:0;${TITLE};font-size:18px;line-height:1.25;font-weight:600}` +
  'img{width:100%;height:auto;border:3px solid #171717;border-radius:20px;background:#fff;box-shadow:5px 5px 0 #171717}' +
  '.soft{color:#45434C}.brand{font-weight:800;text-align:center}' +
  '.stage{display:grid;justify-items:center;gap:12px;padding:20px 16px;border:3px solid #171717;border-radius:32px;background:#F5F04E;box-shadow:5px 5px 0 #171717;text-align:center}' +
  '.stage.done{background:#B8F36B}.character{width:min(64%,210px);height:auto;overflow:visible}' +
  '.card{display:grid;gap:12px;padding:20px;border:3px solid #171717;border-radius:28px;background:#fff;box-shadow:5px 5px 0 #171717}' +
  '.facts{margin:0;display:grid;gap:10px}.facts div{display:flex;justify-content:space-between;align-items:baseline;gap:12px;border-top:2px dashed #171717;padding-top:10px}' +
  '.facts dt{color:#45434C}.facts dd{margin:0;font-weight:800;text-align:right}' +
  `.eq{margin:0;${TITLE};font-size:48px;line-height:1.05;font-weight:800;letter-spacing:-.03em}` +
  '.cta{display:flex;justify-content:center;align-items:center;min-height:60px;padding:12px 20px;border:3px solid #171717;border-radius:999px;background:#171717;color:#fff;box-shadow:5px 5px 0 #FF70B8;font-weight:800;font-size:18px;text-decoration:none}' +
  '.joke{text-align:center;font-weight:700;font-style:italic}' +
  '.ok{padding:14px 16px;border:3px solid #171717;border-radius:20px;background:#B8F36B;font-weight:800}' +
  'form{margin:0}button.cta{width:100%;font-family:inherit;cursor:pointer}form p+p{margin-top:14px}' +
  'label{display:block;font-weight:800;margin-bottom:6px}input[type=text]{width:100%;box-sizing:border-box;min-height:60px;padding:10px 16px;border:3px solid #171717;border-radius:20px;background:#fff;font:inherit;font-size:22px;font-weight:800}' +
  '.help{display:grid;gap:10px;padding:20px;border:3px solid #171717;border-radius:28px;background:#fff;box-shadow:3px 3px 0 #171717}' +
  '.help ol{margin:0;padding-left:1.4em;display:grid;gap:10px}' +
  '.kicker{margin:0;justify-self:start;padding:2px 10px;border:2px solid #171717;border-radius:999px;background:#FF70B8;font-weight:800;letter-spacing:.08em;text-transform:uppercase;font-size:12px}' +
  '.rows{list-style:none;margin:0;padding:0;display:grid;gap:10px}' +
  '.row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 16px;background:#fff;border:3px solid #171717;border-radius:24px;box-shadow:3px 3px 0 #171717;font-weight:800}' +
  '.pill{display:inline-flex;justify-self:center;align-items:center;min-height:36px;border:2px solid #171717;border-radius:999px;padding:4px 14px;color:#171717;font-weight:800;font-size:14px;text-decoration:none}' +
  '.paid{background:#B8F36B}.wait{background:#fff;border-style:dashed}' +
  '.warn{padding:14px 16px;border:3px dashed #171717;border-radius:20px;background:#fff;font-weight:800}';

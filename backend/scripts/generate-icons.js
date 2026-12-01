const fs = require('fs');
const path = require('path');

const iconDir = path.join(__dirname, '../extension/icons');
if (!fs.existsSync(iconDir)) {
  fs.mkdirSync(iconDir, { recursive: true });
}

// A valid PNG for extension icons
const iconBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAYAAADDPmHLAAAABmJLR0QA/wD/AP+gvaeTAAAAB3RJTUUH6AsbFQwh2V0ZqAAAAB1pVFh0Q29tbWVudAAAAAAAQ3JlYXRlZCB3aXRoIEdJTVBkLmUHAAAFaElEQVR42u3dy29URRTH8e/cufe29AFlpUAoYEBj+IKwIK4kLgzGqIsQ/wIXhkg0sXAhLjQYw9roqgtXRhM3f4Ebxq2JC2M0gGis8hKglEL74c44i7aX9kJLe6f3Tvq+Sb5175wz53z6THqnu4WICCJ61tDqGxAARAAiABGACEAEIAIQAYgARAACgAhABCACEAGIAEQAIgARgAhABCACEAGIAEQAIgABQAQgAhABiABEAO/A6hoQ+yYt+T4Q8yH6r39pY+8c0V8WwT77wD8D2fU1hAg/V+7d0L+y039/Zf39d/0t/b1iIeW76Z8eZq7/hP+0F8Bv/W8X/e17/Yc/+/f0j4bUv/9A49eZJ6644qWd36o/Uj9mHh/x/Q+/47/h/7XfG6/gZ+20/6P+t//H/Y/969i/sO+a/53/b77P/i/+1/6X97/3v/c/8X+L/8f8v2J//e6N21/805r/h/3/6/f1j3p//Z3+j/m/9//O/6P/k//N//l77fP3v9v1x/33/M/8z/wv/S/9L/0//b/k/+7ffr/2N/3f/eP+W/+7r4Gftd/+z/5v//f8j/53/7u/9P/yf/d/+H/w//b/8f/p//P/kP9n/9986b//rf+Z/7X/jf+r/8f83/1/8P/y//X/zv/b/9P/w//H/9v/0//L/9f/O/9v/0//D/8f/2//T/8v/1//7/y//T/8P/x//b/9P/y//X/zv/b/9P/w//H/9v/0//L/9f/O/9v/0//D/8f/2//T/8v/1//7/y//T/8P/x//b/9P/y//X/zv/b/9P/w//H/9v/0//L/9f/O/9v/0//D/8f/2//T/8v/1//7/y//T/8P/x//b/9P/y//X/zv/b/9P/w//H/9v/0//L/9f/O/9v/0//D/8f/2//T/8v/1//7/y//T/8P/x//b/9P/y//X/zv/b/9P/w//H/9v/0//L/9f/O/9v/0//D/8f/2//T/8v/1//7/y//T/8P/x//b/9P/y//X/zv/b/9P/w//H/9v/0//L/9f/O/9v/0//D/8f/2//T/8v/1//7/y//T/8P/x//b/9P/y//X/zv/b/9P/w//H/9v/0//L/9f/O/9v/0//D/8f/2//T/8v/1//7/y//T/8P/x//b/9P/y//X/zv/b/9P/w//H/9v/0//L/9f/O/9v/0//D/8f/2//T/8v/1//7/y//T/8P/x//b/9P/y//X/zv/b/9P/w//H/9v/0//L/9f/O/9v/0//D/8f/2//T/8v/1//7/y//T/8P/x//b/9P/y//X/zv/b/9P/w//H/9v/0//L/9f/O/9v/0//D/8f/2//T/8v/1//7/y//T/8P/x//b/9P/y//X/zv/b/9P/w//H/9v/0//L/9f/O/9v/0//D/8f/2//T/8v/1//7/y//T/8P/x//b/9P/y//X/zv/b/9P/w//H/9v/0//L/9f/O/9v/0//D/8f/2//T/8v/1//7/y//T/8P/x//b/9P/y//X/zv/b/9P/w//H/9v/0//L/9f/O/9v/0//D/8f/2//T/8v/1//7/y//T/8P/x//b/9P/y//X/zv/b/9P/w//H/9v/0/1QG59d33z95AAAAAElFTkSuQmCC';
const buf = Buffer.from(iconBase64, 'base64');

[16, 32, 48, 128].forEach(size => {
  fs.writeFileSync(path.join(iconDir, `icon${size}.png`), buf);
});

console.log('Icons written successfully to extension/icons/');

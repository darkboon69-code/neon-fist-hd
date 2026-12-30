// dist/ が単一 HTML になっていること、外部参照がないこと、容量バジェット内であることを確認する
import { readFileSync, readdirSync } from 'node:fs';

const MB = 1024 * 1024;
const TARGET = 50 * MB;
const LIMIT = 60 * MB;

const files = readdirSync('dist', { recursive: true });
const html = readFileSync('dist/index.html');
const text = html.toString('utf8');
// スクリプト本体は対象外にし、タグの属性と CSS の url() だけを見る
const markup = text.replace(/(<script[^>]*>)[\s\S]*?<\/script>/g, '$1');
const external = markup.match(/(?:src|href)=["']?(?!data:|#)[^"'\s>]+|url\(["']?(?!data:|#)[^)]+\)/g);

console.log(`dist/index.html: ${(html.length / MB).toFixed(3)} MB（目標 50MB / 上限 60MB）`);

const errors = [];
if (files.length !== 1) errors.push(`dist に index.html 以外のファイルがあります: ${files.join(', ')}`);
if (external) errors.push(`外部参照が残っています: ${external.slice(0, 5).join(', ')}`);
if (html.length >= LIMIT) errors.push('上限の 60MB 以上です');
else if (html.length > TARGET) console.warn('警告: 目標の 50MB を超えています');

if (errors.length) {
  for (const e of errors) console.error(`エラー: ${e}`);
  process.exit(1);
}

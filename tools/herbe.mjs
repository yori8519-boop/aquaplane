// Emballe la sortie de tools/herbe.html : node tools/herbe.mjs <dossier brut>
import fs from 'fs'; import sharp from 'sharp'; const O = process.argv[2] + '/out/', raw = () => sharp(fs.readFileSync(O + 'herbe.rgba'), { raw: { width: 2048, height: 1024, channels: 4 } });
await raw().webp({ quality: 82, alphaQuality: 90, exact: true }).toFile('assets/flora/herbe.webp'); await raw().flatten({ background: '#9aa7b0' }).resize(1600).jpeg().toFile(O + 'vh.jpg'); console.log(fs.statSync('assets/flora/herbe.webp').size / 1e3 | 0, 'ko');

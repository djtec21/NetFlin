const pkg = require('./package.json');
const [owner, repo] = (pkg.updateRepo || '').split('/');

module.exports = {
  appId: 'com.example.mediatheque',
  productName: 'NetFlin',
  directories: { output: 'release' },
  files: ['dist/**', 'electron/**'],
  asarUnpack: ['node_modules/ffmpeg-static/**'],
  mac: { target: ['dmg', 'zip'] }, // le zip sert aux mises à jour
  win: { target: 'nsis' },
  publish: repo ? [{ provider: 'github', owner, repo }] : null,
};

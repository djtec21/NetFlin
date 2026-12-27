const path = require('path');
const { execFileSync } = require('child_process');
const pkg = require('./package.json');
const [owner, repo] = (pkg.updateRepo || '').split('/');

module.exports = {
  appId: 'com.example.mediatheque',
  productName: 'NetFlin',
  directories: { output: 'release' },
  files: ['dist/**', 'electron/**'],
  asarUnpack: ['node_modules/ffmpeg-static/**'],
  mac: { target: ['dmg', 'zip'], identity: null }, // le zip sert aux mises à jour
  win: { target: 'nsis' },
  publish: repo ? [{ provider: 'github', owner, repo }] : null,
  // Sans certificat Apple : signature locale « ad hoc », pour éviter le message « app endommagée »
  afterPack: async (context) => {
    if (context.electronPlatformName !== 'darwin') return;
    const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
    execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
    execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
  },
};
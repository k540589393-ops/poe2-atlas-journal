'use strict';
const path=require('node:path');
// Version directories contain program files only. All installs share the
// original installation's data without copying a profile or an API key.
const parent=path.dirname(__dirname);
module.exports=path.basename(parent)==='.atlas-updates'&&/^app-v[\d.a-z-]+-[0-9a-f]{12}$/.test(path.basename(__dirname))?path.dirname(parent):__dirname;

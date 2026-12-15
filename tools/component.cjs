'use strict';
const component=process.argv.splice(2,1)[0];
if(!['pob','converter'].includes(component))throw Error('Unknown component');
require(require('node:path').join(require('./update.cjs').active(),'tools','setup-'+component+'.cjs'));

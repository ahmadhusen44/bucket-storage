// Server web sederhana (Node.js + Express) untuk VPS / Sumopod / Cloudways / Compute Engine.
const express = require('express');
const path = require('path');
const app = express();
app.use(express.static(path.join(__dirname, 'public')));
app.listen(process.env.PORT || 3000, () => console.log('Bucket Storage berjalan di port ' + (process.env.PORT || 3000)));

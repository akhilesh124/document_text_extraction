const express = require('express');
const app = express();
const PORT = 3000;

app.get('/', (req, res) => {
  res.send('<h1>Hello from Express!</h1>');
});
const  router  = require('./routes/ai_routes.js'); 
app.use('/', router);

app.listen(PORT, () => {
  console.log(`Server is listening at http://localhost:${PORT}`);
});
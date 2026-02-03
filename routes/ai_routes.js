
var router = require("express").Router();
var aiController = require("../controller/aiController");
const multer = require("multer");
const upload = multer();
router.get(
  "/extract/:key",
  aiController.pollingData
);
router.post(
  "/Base64ExtractData",upload.array("file"),
  aiController.Base64ExtractData
);
module.exports = router;
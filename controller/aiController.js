
const { formatData, formatCommonData } = require("./aiHelper.js");
const { DocumentAnalysisClient, AzureKeyCredential } = require("@azure/ai-form-recognizer");
const { v4: uuidv4 } = require('uuid');
const { PDFDocument } = require("pdf-lib");
const endpoint = process.env.AZURE_DUCUMENT_MODEL_ENDPOINT;
const apiKey = process.env.AZURE_DUCUMENT_MODEL_API_KEY;
const pollingData = {}
const expiry_time = 10 * 60 * 1000


// controller to get data if ai taking more time then expected
exports.pollingData = async (req, res) => {
  client = new DocumentAnalysisClient(endpoint, new AzureKeyCredential(apiKey));
  try {
    var key = req.params.key == undefined ? "abcd" : req.params.key;
    const foundObject = pollingData[key];
      const now = Date.now(); // current timestamp
  Object.keys(pollingData).forEach(key => {
    if (pollingData[key].expiry < now) {
      delete pollingData[key];
    }})

    if (foundObject) {
      res.json(foundObject.value);
    }
    else {
      res.json({
    "status": "pending",
    "message": "Processing taking longer than expected. try again...",
});
    }

  } catch (error) {

      res.json({
    "status": "error occured",
    "message": error,
});

  }
}
// Main Controller to extract data from images and pdf
exports.Base64ExtractData = async (req, res) => {
  try {
    console.log("Entry To Azure Multiple File Text Extraction");

    let filesToProcess = [];
    // Accepts: base64Files (array) or base64Pdf (single)
    const startTime = Date.now();
    const base64Inputs = [];
    if (req.body.base64Input && Array.isArray(req.body.base64Input)) {
      base64Inputs.push(...req.body.base64Input);
    } else if (req.body.base64Input && !Array.isArray(req.body.base64Input)) {
      base64Inputs.push(req.body.base64Input);
    } else if (req.files || req.files.length > 0) {
      var files = req.files.map(file => {
        return file.buffer.toString("base64");
      })
      base64Inputs.push(...files);
    }
    //  Detect type for each base64 input
    if (base64Inputs.length > 0) {
      for (let i = 0; i < base64Inputs.length; i++) {
        const base64 = base64Inputs[i];
        const cleanBase64 = base64.replace(/^data:(.*?);base64,/, "");
        const mimeMatch = base64.match(/^data:(.*?);base64,/);
        const mimeType = mimeMatch ? mimeMatch[1] : undefined;

        // Detect file type by header or prefix
        const isPdf =
          mimeType === "application/pdf" ||
          cleanBase64.substring(0, 10).includes("JVBER"); // PDF magic header

        if (isPdf) {
          console.log(`Splitting PDF ${i + 1}...`);
          const pages = await splitPdfFromBase64(cleanBase64);
          filesToProcess.push(
            ...pages.map((buffer, j) => ({
              originalname: `pdf-${i + 1}-page-${j + 1}.pdf`,
              buffer,
              mimetype: "application/pdf",
            }))
          );
        } else {
          const finalMimeType = mimeType || "image/jpeg";
          filesToProcess.push({
            originalname: `image-${i + 1}.${finalMimeType.split("/")[1]}`,
            buffer: Buffer.from(cleanBase64, "base64"),
            mimetype: finalMimeType,
          });
        }
      }
    }

    //  CASE 2: Multer file upload
    else if (req.files && req.files.length > 0) {
      console.log(`Received ${req.files.length} uploaded files...`);
      filesToProcess = req.files;
    }

    //  No valid input
    else {
      return res.status(400).json({
        error:
          "No valid base64 or file upload detected. Expected base64Files[], base64Pdf, base64Images[], or uploaded files.",
      });
    }
    console.log(`Processing ${filesToProcess.length} file(s)...${Date.now() - startTime}`);
    var commonRawData = []
    var resStatus = false
    var pollingKey = uuidv4();
        setTimeout(() => {
      if (resStatus == false) {
        res.json({ 
          status: "pending",
          message: "Processing taking longer than expected. Please wait...",
          link: "https://stagingboardingtwo.taplocalmarketing.com:9000/staging/ai/extract", 
          key: pollingKey 
        })
        resStatus = true
      }
    }, 58000)
    const filePromises = filesToProcess.map(async (file, index) => {
      try {
        const mimeType = file.mimetype;
        const buffer = file.buffer;
        var timeTaken = Date.now()
        console.log(`Analyzing document for file: ${file.originalname}...`);
        const poller = await client.beginAnalyzeDocument(
          "ParadigmMerchantModel-v3",
          buffer,
          {
            contentType: mimeType,
          },
        );
        console.log("after beginanalyse document", Date.now() - timeTaken)
        const result = await poller.pollUntilDone();
        const extracted = {};
        var tables = []
        if (result.documents && result.documents.length > 0) {
          for (const [key, field] of Object.entries(result.documents[0].fields)) {
            extracted[key] = field.value;
            if (field.kind == "array" && field.values) {
              tables.push(key)
            }
          }
        }
        const cleanedTable = await cleanMultipleTables(result.tables);
        const rawdata = {
          content: result.content,
          table: cleanedTable,
        };
        var pageInfo = (extracted && extracted.PageInfo) ? extracted.PageInfo[0] : index
        console.log("after pollUntilDone page--", pageInfo, Date.now() - timeTaken)
        console.log("tables...page--", pageInfo, tables);
        commonRawData.push({ "documentInfo": extracted, "content": result.content })
          //               if(result.documents[0].confidence<0.10){
          // console.log("confidence",result.documents[0].confidence)
        // return {
        //   fileName: file.originalname,
        //   message: "Extraction failed. The image quality is too low to process",
        //   confidence:result.documents[0].confidence
        // };
        // }
        // else{
        if (index == filesToProcess.length - 1) {
          console.log("resolving two promise....")
          const [formattedCommonData, formattedData] = await Promise.all([formatCommonData(
            JSON.stringify(commonRawData)), formatData(
              JSON.stringify(rawdata), tables,cleanedTable)]);
          console.log("timeTaken formattedCommonData, formattedData page--", pageInfo, Date.now() - timeTaken)
          return {
            pageNumber: pageInfo,
            fileName: file.originalname,
            formattedCommonData: formattedCommonData,
            formattedData: formattedData,
          };
        }
        else {
          console.log("resolving one promise....")
          const [formattedData] = await Promise.all([formatData(
            JSON.stringify(rawdata), tables,cleanedTable)]);
          console.log("timeTaken formattedData page--", pageInfo, Date.now() - startTime)
          return {
            pageNumber: pageInfo,
            fileName: file.originalname,
            formattedData: formattedData,
          };
        }
      // }
      } catch (error) {
        console.log("errrrrrrr", error)
        return {
          fileName: file.originalname,
          error: error.message,
          message: "Extraction failed. The image quality is too low to process"
        };
      }
    });
    const results = await Promise.all(filePromises);

    pollingData[pollingKey] = {
      value: {
        status: "success",
        key: pollingKey,
        message: "completed",
        TotalTime: Date.now() - startTime,
        totalFiles: results.length,
        results,
      },
      expireAt: Date.now() + expiry_time,
    }
    setTimeout(() => {
      delete pollingData[pollingKey];
    }, expiry_time)
    if (resStatus == false) {
      res.json({
        status: "success",
        key: pollingKey,
        message: "completed",
        TotalTime: Date.now() - startTime,
        totalFiles: results.length,
        results,
      });
      resStatus = true
    }
  } catch (error) {
    console.error("Upload Error:", error);
    res.status(500).json({
      error: error.message,
      message: "Extraction failed. Please verify your input.",
    });
  }
};
// Helper: Split a Base64 PDF into individual page Buffers 
async function splitPdfFromBase64(base64Pdf) {
  const pdfData = Uint8Array.from(Buffer.from(base64Pdf, "base64"));
  const pdfDoc = await PDFDocument.load(pdfData);
  const totalPages = pdfDoc.getPageCount();
  const pageBuffers = [];

  for (let i = 0; i < totalPages; i++) {
    const newPdf = await PDFDocument.create();
    const [page] = await newPdf.copyPages(pdfDoc, [i]);
    newPdf.addPage(page);
    const pdfBytes = await newPdf.save();
    pageBuffers.push(Buffer.from(pdfBytes));
  }

  return pageBuffers;
}
// function to shorten the raw data for OpenAI
async function cleanMultipleTables(tables) {
  return tables.map(table => {
    return {
      rowCount: table.rowCount,
      columnCount: table.columnCount,
      cells: table.cells
        .filter(cell => cell.content && cell.content.trim() !== "") // remove empty cells
        .map(cell => ({
          rowIndex: cell.rowIndex,
          columnIndex: cell.columnIndex,
          rowSpan: cell.rowSpan,
          columnSpan: cell.columnSpan,
          content: cell.content
        }))
    };
  });
}
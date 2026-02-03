const { AzureOpenAI } = require("openai");
const endpoint = process.env.AZURE_OPENAI_ENDPOINT;
const apiKey = process.env.AZURE_OPENAI_API_KEY;
const deployment = process.env.AZURE_OPENAI_DEPLOYMENT;
const apiVersion = process.env.AZURE_OPENAI_API_VERSION;
const options = { endpoint, apiKey, deployment, apiVersion };
const client = new AzureOpenAI(options);

// to extract commonData needed called only one time with last page.
async function formatCommonData(rawText) {
try {
       var   prompt = `
You are a strict data extractor. Extract structured information from the text and return **only valid JSON**.
Rule:
-date formate 04/30/25
-recognise and select documentType from  banktech,accepta,oriental,dynamic payments,epaymentamerica,first bank,1 first bank,merchant services,allied commercial financial,clover,merchant service llc,banco popular,ecs. or find from given data
Schema Example:
{
  "Merchant Info": {
            "documentType":""
            "Business Name": "",
            "Address": "",
            "Send Inquiries To": "",
            "Merchant Number": "",
            "Phone": "",
            "Fax": "",
            "Email": "",
            "Contact": ""
        },
        "Statement Date": "08/31/25"
  "Duration": {
            "From": "04/30/25",
            "To": "04/30/25"
        },
Now extract data from:

Raw Text:
${rawText}
`;
 console.log("Azure OpenAI Called To Clean Formate commonData.....");
    const response = await client.chat.completions.create({
      messages: [{ role: "user", content: prompt }],
      temperature: 0,
      model: deployment,
    });
    console.log("CommonData Cleaned And Formatted With Azure OpenAI");
    const content = response.choices?.[0]?.message?.content;
    if (!content) throw new Error("No response from model");
    return JSON.parse(content);
  } catch (err) {
    console.error("Error extracting data:", err.message);
    throw err;
  }
}
// helper function to format data with openAI
async function formatData(rawTextd, table ,tableData) {
  try {
    prompt = "";

    var rawText = await normalizeAmounts(rawTextd)
    // console.log("normalise doc",rawText)
    prompt = await getDynamicSchema(table, tableData)
    console.log("prompt",prompt)
    if (prompt == "") {
      return { "status": "no data available" }
    }
    else {
      console.log("Azure OpenAI Called To Clean Formate Data.....");
      const response = await client.chat.completions.create({
        messages: [{ role: "system", content: prompt }, { role: "user", content: rawText }],
        temperature: 0,
        model: deployment,
      });
      console.log("Data Cleaned And Formatted With Azure OpenAI");
      var content = response.choices?.[0]?.message?.content;
      if (!content) throw new Error("No response from model");
      return JSON.parse(content);
    }
  } catch (err) {
    console.error("Error extracting data:", err.message);
    throw err;
  }
}
module.exports = { formatData,formatCommonData };
// to clean unexpected characters in rawData
async function normalizeAmounts(text) {
  if (!text) return "";

  let out = text
    .replace(/[€£¥₱₹]/g, "")  
    .replace(/\$/g, "")        
    .replace(/[–—−]/g, "-")    
    .replace(/\u00A0/g, " ")  
    .replace(/\s{2,}/g, " "); 

  const numberRegex = /\d[\d.,]*(?:-\d+)?/g;

  out = out.replace(numberRegex, (m) => {
    let s = m;
    if (/-$/.test(s)) s = "-" + s.slice(0, -1);
    s = s.replace(/[^\d.,-]/g, "");
    const lastComma = s.lastIndexOf(",");
    const lastDot = s.lastIndexOf(".");
    const commaIsDecimal = lastComma > lastDot;
    if (commaIsDecimal) {
      s = s.replace(/\./g, ""); 
      s = s.replace(/,/g, "."); 
    } else {
      s = s.replace(/,/g, "");
    }
    return s;
  });

  return out.trim();
}
// Schema table specific to control the output of openAI.
const schemas = {
  //banktech
  "Summary": { "Amount Submitted": "", "Third Party Transactions": "", "Adjustments/Chargebacks": "", "Fees Charged": "", "Total Amount Funded to Your Bank": "" ,
    "Sales": { "number of Items": "", "Dollar Amounts": "" }, "Returns": { "number of Items": "", "Dollar Amounts": "" } 
  },
  "Summary By Card Type": [{
    "Card Type": "", "Average Ticket": "", "Total Gross Sales You Submitted": { "Items": "", "Amount": "" }, "Refunds": { "Items": "", "Amount": "" }, "Total Amount You Submitted": { "Amount": "" }
  }],
  "Transaction Fees": { "<FeesType>": [{ "Name": "", "Type": "", "Amount": "" }] },
  "Amounts Funded By Batch": [{ "Date Submitted": "", "Batch Number": "", "Submitted Amount": "", "Third Party Transactions": "", "Adjustments/Chargebacks": "", "Fees Charged": "", "Funded Amount": "" }],
  "Amounts Submitted": { "<FeesType>":"","Total":"" ,},
  "Third Party Transactions": [{ "Date": "", "Description": "", "Amount": "" }],
  "Adjustments/Chargebacks": [{ "Date": "", "Description": "", "Amount": "" }],
  "Tax Gross Reportable Sales By Tin": [{ "Month": "", "Description": "", "Total": "", "YTD Total": "" }],
  "Fees Charged": {
    "<FeesType>": [{ "Date": "", "Type": "", "Description": "", "Volume": "12.23", "Rate": "0.00001", "Amount": "" }],
    "Totals": { "Card Fees": "", "Miscellaneous Fees": "", "Total": "" },
  },
  "Funded Summary By Day": [{"Date": "","Submitted Amount": "","Volume w/t Cash Discount": "","Third Party Transactions": "","Adjustments / Chargebacks": "","Fees Charged": "","Cash Discount": "","Funded Amount": ""},],
  "Processing Summary By Batch" : [{ "BatchId": "", "Submit Date": "", "Average Ticket": "", "Total Gross Sales You Submitted": { "Items": "", "Amount": "" }, "Refunds": { "Items": "", "Amount": "" }, "Total Amount You Submitted": { "Items": "", "Amount": "" } }],

  //accepta
  "Deposits": [{ "Date": "", "Reference Number": "", "Items": "", "Sales": "", "Credits": "", "Discount": "", "Net Deposit": "" }],
  "Deposite Item Summary":[{"<Discription>" : { "Items": "", "Amount": "",}}],
  "Settlement/Discount": [{ "Description": "", "Item": "", "Amount": "", "Avg Ticket": "", "Disc Rate": "", "Item Rate": "", "Fee Amount": "" }],
  "Surcharges/PIN Debit Network Fees": [{ "Description": "", "Items": "", "Amount": "", "Fee Amount": "" }],
  // oriental
  "Account Activity Summary": { "Net Sales": "", "Third Party Transactions": "", "Adjustments/Chargebacks": "", "Processing Fees": "", "Account Activity Totals": "" },
  "Fees Summary": {
    "<FeesType>": [{ "Date": "", "Type": "", "Description": "", "Volume": "", "Rate": "", "Total": "" }],
    "MISC": [{ "Date": "", "Type": "", "Description": "", "Quantity": "", "Rate": "", "Total": "" }]
  },
  //dynamic payments
  //epaymentamerica
  "Interchange Charges/ Program Fees": {
    "MASTERCARD": [{ "Product/Description": "", "Sales Total": "", "Number Of Transaction": "", "Interchange Program": { "Rate": "", "Cost per Transaction": "" }, "Sub Total": "", "Total Interchange/program charges": "" }],
    "Miscellaneous Fees": [{ "Product/Description": "", "Sales Total": "", "Number Of Transaction": "", "Interchange Program": { "Rate": "", "Cost per Transaction": "" }, "Sub Total": "", "Total Interchange/program charges": "" }],
    "Totals": { "Product/Description": "", "Sales Total": "", "Number Of Transaction": "", "Interchange Program": { "Rate": "", "Cost per Transaction": "" }, "Sub Total": "", "Total Interchange/program charges": "" }
  },
    "Interchange Charges/program Fees": {
    "<FeesType>": [{ "Product/Description": "", "Sales Total": "", "Number Of Transaction": "", "Interchange Program": { "Rate": "", "Cost per Transaction": "" }, "Sub Total": "", "Total Interchange/program charges": "" }],
    "Miscellaneous Fees": [{ "Product/Description": "", "Sales Total": "", "Number Of Transaction": "", "Interchange Program": { "Rate": "", "Cost per Transaction": "" }, "Sub Total": "", "Total Interchange/program charges": "" }],
    "Totals": { "Product/Description": "", "Sales Total": "", "Number Of Transaction": "", "Interchange Program": { "Rate": "", "Cost per Transaction": "" }, "Sub Total": "", "Total Interchange/program charges": "" }
  },
  // first bank 
  "Account Summary": { "<DescriptionType>": "", },
  "Summary By Day": [{ "Date Submitted": "", "Submitted Amount": "", "Chargebacks/Reversals": "", "Adjustments": "", "Fees": "", "Amount Processed": "" }],
  "Chargeback/Reversals": [{ "Date": "", "Reference No": "", "Description": "", "Card Last 4": "", "Amount": "" }],
  "Adjustment": [{ "Date": "", "Description": "", "Amount": "" }],
  "Fees": {
    "Transaction Fees": { "<FeesType>": [{ "Name": "", "Type": "", "Amount": "" }] },
    "Debit Network Fees": [{ "Name": "", "Type": "", "Amount": "" }],
    "Account Fees": [{ "Name": "", "Type": "", "Amount": "" }],
    "Equipment Fees": [{ "Name": "", "Type": "", "Amount": "" }],
    "<FeesType>": [{ "Date": "", "Type": "", "Description": "", "Volume": "", "Rate": "", "Total": "" }],
    "MISC": [{ "Date": "", "Type": "", "Description": "", "Quantity": "", "Rate": "", "Total": "" }],
    "Totals": { "Interchange Charges": "", "Service Charges": "", "Fees": "", "Overall Total": "" }
  },
  // 1 first bank
  "Balance Summary": { "<FeesType>": { "Number": "", "Amounts": "" } },
  "Disbursement Activity": { "SETTLED 1": [{ "Routing Transit": "", "Account NBR": "", "Type": "", "Method": "", "Amount": "" }, { "Routing Transit": "", "Account NBR": "", "Type": "", "Method": "", "Amount": "" }] },
  "Product Summary": {
    "<ProductType>": { "BATCH HEADER CREDIT": { "Number": "", "Amounts": "" }, "SYSTEM SETTLEMENT CREDIT - ACH": { "Number": "", "Amounts": "" } },
  },
  "Merchant Level":{ "<DescriptionType>": { "Number": "", "Amount": "" }, },
  "TARJETA DEBITO":{ "<DescriptionType>": { "Number": "", "Amount": "" }, },
  "Detail Transaction": [{ "Batch Date": "", "Source": "", " NBR": "", "T/C": "", " L/M": "", " Transaction Amount": "", " Description": "", "Settled Date": "" }],
  "Batch Deposit Details": [{ "Date": "", "Source": "", " NBR": "", "NBR Items ": "Post Date", " Batch Amount": "" }],
  //merchant services
  "Fee/Charges Category": { "Credit Card Processing charges": { "Fee Summary": "" }, "Payment Network and Associated Fees": { "Fee Summary": "" }, "Other fees": { "Fee Summary": "" }, "Other fees": { "Total Charges and Fees": "" } },
  "Volume Recap": [{ "<FeesType>": { "Sales": { "Item Count": "", "Amount": "" }, "Credits": { "Item Count": "", "Amount": "" }, "Net Sales": { "Amount": "" } } }],
  "Batch Deposits": { "Batch Date": "", "Settlement Date": "", "Reference Number": "", "Batch Number": "", "Card Type": "", "Paid by Merchant Payment Services": "", "Paid by Others": "", "Total Batch Amount": "" },
  "Credit Card Processing Charges": [{ "Description": "", "Sales Amount": "", "Item Count": "", "Discount Rate": "", "Item Rate": "", "Discount Charges": "", "Item Charge": "" }],
  "Payment Network And Associated Fees": [{ "Description": "", "Amount": "", "Item Count": "", "Percentage Rate": "", "Per Item Rate": "", "Fee Amount": "" }],
  "Other Transaction Charges": [{ "Description": "", "DR CR": "", "Sales Amount": "", "Discount Rate": "", "Discount Charges": "", "Item Count": "", "Per Item Rate": "" }],
  "Other Fees": [{ "Description": "", "Items": "", "Rate": "", "Total": "" }],
  "Non Taxable ltems": [{ "Description": "", "Items": "", "Rate": "", "Total": "" }],
  //allied commercia financial
  "Amounts Submitted by Card Type": [{ "MASTERCARD": "", "AMEX": "", "VISA": "", "DISCOVER ACQ": "", "INTERLINK": "", "Total Submitted": "" }],
  "Tax Gross Reportable Sales": { "Month": "", "Description": "", "Total": "", "YTD Total": "" },

  //clover
  "Summary By Batch": [{ "Batch": "", "Submit Date": "", "Average Ticket": "", "Total Gross Sales You Submitted": { "Items": "", "Amount": "" }, "Refunds": { "Items": "", "Amount": "" }, "Total Amount You Submitted": { "Items": "", "Amount": "" } }],

  // merchant service llc
  // banco popular
  "Fee Summary": { "<DescriptionType>": { "Number": "", "Amount": "" }, },
  "VISA": { "<DescriptionType>": { "Number": "", "Amount": "" }, },
  "Master Card": { "<DescriptionType>": { "Number": "", "Amount": "" }, },
  "ATH": { "<DescriptionType>": { "Number": "", "Amount": "" }, },
  "ATH MOVIL": { "<DescriptionType>": { "Number": "", "Amount": "" }, },
  "Discover": { "<DescriptionType>": { "Number": "", "Amount": "" }, },
  "Amex Optblue": { "<DescriptionType>": { "Number": "", "Amount": "" },},
  "Processing fee": { "<DescriptionType>": { "account": "LAC VI INTL PROCESSING FEE", "Description": "UST 5 TRANSACTIONS AT .055000", "Type": "Interchange charges", "Amount": "0.20" } },
  "Detail History": [
    { "Date": "", "Batch": "", "Amount": "" },
  ],
  "EBT CASH": { "<DescriptionType>": { "Number": "", "Amount": "" }, },
  "EBT FOOD": { "<DescriptionType>": { "Number": "", "Amount": "" }, }
}
// Rule will applied with table specific.
const Rules = {
  "Fees Charged": "Dynamic keys like <FeesType> represent example Master Card ,Visa, DCVRACQ, MISC etc",
  "Fees": "Dynamic keys like <FeesType> represent example Master Card ,Visa, DCVRACQ etc",
  "Fees Summary": "Dynamic keys like <FeesType> represent example Master Card ,Visa, DCVRACQ etc",
  "Balance Summary": "Dynamic keys like <FeesType> represent example Master Card ,Visa, DCVRACQ etc",
  "Volume Recap": "Dynamic keys like <FeesType> represent example Master Card ,Visa, DCVRACQ etc",
  "Product Summary": "<ProductType> represent example PRODUCT 00 - MERCHANT LEVEL ,PRODUCT 01 - VISA, DCVRACQ etc",
  "Fee Summary": "<DescriptionType> represent example SALES, DISCOUNT,DISCOUNTRATE etc, Amount example 11,006.35 adj->11006.35",
  "VISA": "<DescriptionType> represent example SALES, DISCOUNT,DISCOUNTRATE etc, Amount example 11,006.35 adj->11006.35",
  "Master Card": "<DescriptionType> represent example SALES, DISCOUNT,DISCOUNTRATE etc, Amount example 11,006.35 adj->11006.35",
  "ATH": "<DescriptionType> represent example SALES, DISCOUNT,DISCOUNTRATE etc, Amount example 11,006.35 adj->11006.35",
  "ATH MOVIL": "<DescriptionType> represent example SALES, DISCOUNT,DISCOUNTRATE etc, Amount example 11,006.35 adj->11006.35",
  "Discover": "<DescriptionType> represent example SALES, DISCOUNT,DISCOUNTRATE etc, Amount example 11,006.35 adj->11006.35",
  "Amex Optblue": { "<DescriptionType>": { "Number": "", "Amount": "" },},
  "Fees": "<DescriptionType> represent example SALES, DISCOUNT,DISCOUNTRATE etc, Amount example 11,006.35 adj->11006.35",
  "Processing fee": "<DescriptionType> represent example SALES, DISCOUNT,DISCOUNTRATE etc, Amount example 11,006.35 adj->11006.35",
  "EBT CASH": "<DescriptionType> represent example SALES, DISCOUNT,DISCOUNTRATE etc, Amount example 11,006.35 adj->11006.35",
  "EBT FOOD": "<DescriptionType> represent example SALES, DISCOUNT,DISCOUNTRATE etc, Amount example 11,006.35 adj->11006.35",
  "VISA": "<DescriptionType> represent example SALES, DISCOUNT,DISCOUNTRATE etc, Amount example 11,006.35 adj->11006.35",
  "TARJETA DEBITO":"<DescriptionType> represent example SALES, DISCOUNT,DISCOUNTRATE etc, Amount example 11,006.35 adj->11006.35",
  "Merchant Level" :"<DescriptionType> represent example SALES, DISCOUNT,DISCOUNTRATE etc, Amount example 11,006.35 adj->11006.35",
  "Detail History" :"Amount example 100.36 adj->100.36",
  "Interchange Charges/program Fees" :"<FeesType> example Master Card ,Visa, DCVRACQ etc",
  "Interchange Charges/ Program Fees" :"<FeesType> example Master Card ,Visa, DCVRACQ etc",
  "Amounts Submitted": "<FeesType> example Date,Master Card ,MC,Visa, DCVRACQ etc",
  "Account Summary": "<DescriptionType> represent example TotalAmount Submitted,Third Party Transactions,Adjustments/Chargebacks etc, Amount example 11,006.35 adj->11006.35",

}
// to map table schema and Rules for openAI Prompt
async function getDynamicSchema(tables,tableData) {
  const dynamicSchema = {};
  const dynamicRule = {};
  const usedRuleValues = new Set();
  if (tables.length > 0 ) {
tables.forEach(doc => {
  const schema = schemas[doc];
  const rule = Rules[doc];
  if (schema) {
    dynamicSchema[doc] = schema;
  }
  if(rule){
  if (!usedRuleValues.has(rule)) {
      dynamicRule[doc] = rule;
      usedRuleValues.add(rule);
    }
  }
});
  }
      if (tableData && tableData.length > 0) {
    tableData.forEach(str => {
         doc = str.cells[0].content.toLowerCase().split(" ").map(word=>word.charAt(0).toUpperCase()+word.slice(1)).join(" ");
         console.log("tableData",doc)
        const schema = schemas[doc];
  const rule = Rules[doc];
  if (schema) {
    dynamicSchema[doc] = schema;
  }
  if(rule){
  if (!usedRuleValues.has(rule)) {
      dynamicRule[doc] = rule;
      usedRuleValues.add(rule);
    }
  }
    });
  }
if(Object.values(dynamicSchema).length > 0){
    var Schema = `You are a strict data extractor. Extract structured information from the text and return Don,t add json**only valid JSON** 
  Rules : ${JSON.stringify(dynamicRule)}"Schema:
:${JSON.stringify(dynamicSchema)}`;
  }
  else {
    Schema = ""
  }

  return Schema
}
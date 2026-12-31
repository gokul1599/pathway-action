// src/core/errors.ts
var PathwayError = class extends Error {
  code;
  targetPath;
  constructor(code, message, options) {
    super(message, options?.cause !== void 0 ? { cause: options.cause } : void 0);
    this.name = new.target.name;
    this.code = code;
    this.targetPath = options?.targetPath;
  }
};
var InvalidRepositoryPathError = class extends PathwayError {
  constructor(message, targetPath, cause) {
    super("INVALID_REPOSITORY_PATH", message, {
      ...targetPath !== void 0 ? { targetPath } : {},
      ...cause !== void 0 ? { cause } : {}
    });
  }
};
var MissingDirectoryError = class extends PathwayError {
  constructor(targetPath, cause) {
    super("MISSING_DIRECTORY", `Directory does not exist: ${targetPath}`, {
      targetPath,
      ...cause !== void 0 ? { cause } : {}
    });
  }
};
var PermissionError = class extends PathwayError {
  constructor(message, targetPath, cause) {
    super("PERMISSION_ERROR", message, {
      ...targetPath !== void 0 ? { targetPath } : {},
      ...cause !== void 0 ? { cause } : {}
    });
  }
};
var ScanLimitExceededError = class extends PathwayError {
  limitName;
  limitValue;
  constructor(limitName, limitValue, message, targetPath) {
    super(
      "SCAN_LIMIT_EXCEEDED",
      message ?? `Scan limit exceeded for ${limitName} (max: ${limitValue}).`,
      targetPath !== void 0 ? { targetPath } : void 0
    );
    this.limitName = limitName;
    this.limitValue = limitValue;
  }
};
var InvalidMetadataFileError = class extends PathwayError {
  constructor(message, targetPath, cause) {
    super("INVALID_METADATA_FILE", message, {
      ...targetPath !== void 0 ? { targetPath } : {},
      ...cause !== void 0 ? { cause } : {}
    });
  }
};

// src/action/github.ts
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
function escapeWorkflowCommandData(value) {
  return value.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
}
async function writeActionOutput(outputFilePath, name, value) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(name)) {
    throw new Error(`Invalid output name: ${name}`);
  }
  const delimiter = `ghadelimiter_${randomUUID().replace(/-/g, "")}`;
  const content = `${name}<<${delimiter}
${value}
${delimiter}
`;
  await fs.appendFile(outputFilePath, content, "utf8");
}
async function writeStepSummaryFile(summaryFilePath, markdown) {
  await fs.appendFile(summaryFilePath, markdown, "utf8");
}
async function writeJsonReportFile(tempDir, report) {
  await fs.mkdir(tempDir, { recursive: true });
  const fileName = `pathway-report-${Date.now()}-${randomUUID().slice(0, 8)}.json`;
  const reportPath = path.join(tempDir, fileName);
  await fs.writeFile(reportPath, JSON.stringify(report, null, 2), "utf8");
  return reportPath;
}

// src/action/runner.ts
import os from "node:os";

// src/analyzers/contribution.ts
var TEST_DIR_NAMES = /* @__PURE__ */ new Set(["test", "tests", "__tests__", "spec", "specs"]);
var DOCS_DIR_NAMES = /* @__PURE__ */ new Set(["docs", "doc"]);
var contributionAnalyzer = {
  id: "contribution",
  name: "Contribution Guidance Analyzer",
  analyze(context) {
    const docs = context.previousMetadata?.["docs"];
    let issueTemplates = false;
    let pullRequestTemplate = false;
    let testDirectory = false;
    let docsDirectory = false;
    for (const entry of context.entries) {
      const lowerRel = entry.relativePath.toLowerCase();
      const lowerName = entry.name.toLowerCase();
      if (entry.type === "directory") {
        if (entry.depth === 1 && TEST_DIR_NAMES.has(lowerName)) {
          testDirectory = true;
        }
        if (entry.depth === 1 && DOCS_DIR_NAMES.has(lowerName)) {
          docsDirectory = true;
        }
        continue;
      }
      if (lowerRel.startsWith(".github/issue_template/") || lowerRel === ".github/issue_template.md" || lowerRel === "issue_template.md") {
        issueTemplates = true;
      }
      if (lowerRel === ".github/pull_request_template.md" || lowerRel.startsWith(".github/pull_request_template/") || lowerRel === "pull_request_template.md") {
        pullRequestTemplate = true;
      }
    }
    const contributingGuide = docs?.contributing ?? false;
    const codeOfConduct = docs?.codeOfConduct ?? false;
    const license = docs?.license ?? false;
    const ciWorkflows = docs?.ciWorkflows ?? false;
    const availableResources = [];
    const missingOptional = [];
    if (contributingGuide) availableResources.push("CONTRIBUTING guide");
    else missingOptional.push("CONTRIBUTING guide");
    if (codeOfConduct) availableResources.push("CODE_OF_CONDUCT");
    else missingOptional.push("CODE_OF_CONDUCT");
    if (license) availableResources.push("LICENSE");
    else missingOptional.push("LICENSE");
    if (issueTemplates) availableResources.push("Issue templates");
    else missingOptional.push("Issue templates");
    if (pullRequestTemplate) availableResources.push("Pull request template");
    else missingOptional.push("Pull request template");
    if (ciWorkflows) availableResources.push("GitHub Actions workflows");
    if (testDirectory) availableResources.push("Test directory");
    if (docsDirectory) availableResources.push("Documentation directory");
    const findings = [];
    if (contributingGuide) {
      findings.push({
        id: "contrib-guide-present",
        severity: "info",
        category: "contribution",
        title: "Contribution instructions available",
        message: "A contribution guide was detected and can be reviewed before submitting changes."
      });
    } else {
      findings.push({
        id: "contrib-guide-missing",
        severity: "info",
        category: "contribution",
        title: "No contribution guide detected",
        message: "No CONTRIBUTING file was found. This optional file helps new contributors understand project conventions."
      });
    }
    if (!codeOfConduct) {
      findings.push({
        id: "contrib-coc-missing",
        severity: "info",
        category: "contribution",
        title: "No code of conduct detected",
        message: "No optional CODE_OF_CONDUCT file was detected."
      });
    }
    if (!pullRequestTemplate) {
      findings.push({
        id: "contrib-pr-template-missing",
        severity: "info",
        category: "contribution",
        title: "No pull request template detected",
        message: "No optional pull request template was detected."
      });
    }
    if (testDirectory) {
      findings.push({
        id: "contrib-tests-available",
        severity: "info",
        category: "contribution",
        title: "Test directory detected",
        message: "A dedicated test directory exists and is a good place for beginners to explore expected behavior."
      });
    }
    const summary = {
      contributingGuide,
      codeOfConduct,
      license,
      issueTemplates,
      pullRequestTemplate,
      ciWorkflows,
      testDirectory,
      docsDirectory,
      availableResources,
      missingOptional
    };
    return {
      findings,
      metadata: { contribution: summary }
    };
  }
};

// node_modules/smol-toml/dist/error.js
function getLineColFromPtr(string, ptr) {
  let lines = string.slice(0, ptr).split(/\r?\n/);
  return [lines.length, lines.pop().length + 1];
}
function makeCodeBlock(string, line, column) {
  let lines = string.split(/\r?\n/);
  let codeblock = "";
  let numberLen = (Math.log10(line + 1) | 0) + 1;
  for (let i = line - 1; i <= line + 1; i++) {
    let l = lines[i - 1];
    if (!l)
      continue;
    codeblock += i.toString().padEnd(numberLen, " ");
    codeblock += ":  ";
    codeblock += l;
    codeblock += "\n";
    if (i === line) {
      codeblock += " ".repeat(numberLen + column + 2);
      codeblock += "^\n";
    }
  }
  return codeblock;
}
var TomlError = class _TomlError extends Error {
  line;
  column;
  codeblock;
  constructor(message, options) {
    const [line, column] = getLineColFromPtr(options.toml, options.ptr);
    const codeblock = makeCodeBlock(options.toml, line, column);
    super(`Invalid TOML document: ${message}

${codeblock}`, options);
    this.line = line;
    this.column = column;
    this.codeblock = codeblock;
  }
  /** @internal */
  static x(message, ctx, ptr) {
    throw new _TomlError(message, { toml: ctx.s, ptr: ptr ?? ctx.p });
  }
};

// node_modules/smol-toml/dist/primitive.js
function parseString(ctx) {
  let startPtr = ctx.p;
  let c = ctx.s.charCodeAt(ctx.p++);
  let first = c;
  let isLiteral = c === 39;
  let isMultiline = c === ctx.s.charCodeAt(ctx.p) && c === ctx.s.charCodeAt(ctx.p + 1);
  if (isMultiline) {
    if ((c = ctx.s.charCodeAt(ctx.p += 2)) === 10)
      ctx.p++;
    else if (c === 13 && ctx.s.charCodeAt(ctx.p + 1) === 10)
      ctx.p += 2;
  }
  let parsed = "";
  let sliceStart = ctx.p;
  let state = 0;
  for (; ctx.p < ctx.s.length; ctx.p++) {
    c = ctx.s.charCodeAt(ctx.p);
    if (isMultiline && (c === 10 || c === 13 && ctx.s.charCodeAt(ctx.p + 1) === 10)) {
      state = state && 3;
    } else if (c < 32 && c !== 9 || c === 127) {
      TomlError.x("control characters are not allowed in strings", ctx);
    } else if ((!state || state === 3) && c === first && (!isMultiline || ctx.s.charCodeAt(ctx.p + 1) === first && ctx.s.charCodeAt(ctx.p + 2) === first)) {
      if (isMultiline) {
        if (ctx.s.charCodeAt(ctx.p + 3) === first)
          ctx.p++;
        if (ctx.s.charCodeAt(ctx.p + 3) === first)
          ctx.p++;
      }
      if (!state) {
        let s = ctx.s.slice(sliceStart, ctx.p);
        parsed = parsed ? parsed + s : s;
      }
      ctx.p += isMultiline ? 3 : 1;
      return parsed;
    } else if (!state) {
      if (!isLiteral && c === 92) {
        parsed += ctx.s.slice(sliceStart, sliceStart = ctx.p);
        state = 1;
      }
    } else if (state === 1) {
      if (c === 120 || c === 117 || c === 85) {
        let errPtr = ctx.p++ - 1;
        let value = 0;
        let len = c === 120 ? 2 : c === 117 ? 4 : 8;
        for (let j = 0; j < len; j++, ctx.p++) {
          let hex = ctx.s.charCodeAt(ctx.p);
          let digit = (
            /* 0-9 */
            hex >= 48 && hex <= 57 ? hex - 48 : (
              /* A-F */
              hex >= 65 && hex <= 70 ? hex - 65 + 10 : (
                /* a-f */
                hex >= 97 && hex <= 102 ? hex - 97 + 10 : -1
              )
            )
          );
          if (digit < 0)
            TomlError.x("invalid non-hex character in unicode escape", ctx);
          value = value << 4 | digit;
        }
        if (value < 0 || value > 1114111 || value >= 55296 && value <= 57343) {
          TomlError.x("invalid unicode escape", ctx, errPtr);
        }
        parsed += String.fromCodePoint(value);
        sliceStart = ctx.p--;
        state = 0;
      } else if (isMultiline && (c === 32 || c === 9)) {
        state = 2;
      } else {
        if (c === 98)
          parsed += "\b";
        else if (c === 116)
          parsed += "	";
        else if (c === 110)
          parsed += "\n";
        else if (c === 102)
          parsed += "\f";
        else if (c === 114)
          parsed += "\r";
        else if (c === 101)
          parsed += "\x1B";
        else if (c === 34)
          parsed += '"';
        else if (c === 92)
          parsed += "\\";
        else
          TomlError.x("unrecognised escape sequence", ctx);
        sliceStart = ctx.p + 1;
        state = 0;
      }
    } else if (c !== 32 && c !== 9) {
      if (state === 2)
        TomlError.x("invalid escape: only line-ending whitespace may be escaped", ctx, sliceStart);
      state = !isLiteral && c === 92 ? 1 : 0;
      sliceStart = ctx.p;
    }
  }
  TomlError.x("unfinished string", ctx, startPtr);
}

// node_modules/smol-toml/dist/date.js
var DATE_TIME_RE = /^(\d{4}-\d{2}-\d{2})?[Tt ]?(?:(\d{2}):\d{2}(?::\d{2}(?:\.\d+)?)?)?(Z|z|[-+]\d{2}:\d{2})?$/i;
var TomlDate = class _TomlDate extends Date {
  #hasDate = false;
  #hasTime = false;
  #offset = null;
  constructor(date, fasttype, unsafeDelim) {
    let hasDate = true;
    let hasTime = true;
    let offset = "Z";
    let c;
    if (typeof date === "string") {
      if (fasttype)
        prep: {
          if (fasttype < 3) {
            if (+date.slice(11, 13) > 23) {
              date = "";
              break prep;
            }
            if (fasttype === 2) {
              offset = null;
              date += "Z";
            } else if ((c = date.charCodeAt(date.length - 1)) !== 90 && c !== 122) {
              offset = date.slice(date.length - 6);
            }
            if (unsafeDelim)
              date = date.slice(0, 10) + "T" + date.slice(11);
          } else if (fasttype === 4) {
            date = +date.slice(0, 2) > 23 ? "" : `0000-01-01T${date}Z`;
          }
          hasDate = fasttype !== 4;
          hasTime = fasttype !== 3;
        }
      else {
        let match = date.match(DATE_TIME_RE);
        if (match) {
          if (!match[1]) {
            hasDate = false;
            date = `0000-01-01T${date}`;
          }
          hasTime = !!match[2];
          hasTime && date[10] === " " && (date = date.replace(" ", "T"));
          if (match[2] && +match[2] > 23) {
            date = "";
          } else {
            offset = match[3] || null;
            if (!offset && hasTime)
              date += "Z";
          }
        } else {
          date = "";
        }
      }
    }
    super(date);
    if (!isNaN(this.getTime())) {
      this.#hasDate = hasDate;
      this.#hasTime = hasTime;
      this.#offset = offset;
    }
  }
  isDateTime() {
    return this.#hasDate && this.#hasTime;
  }
  isLocal() {
    return !this.#hasDate || !this.#hasTime || !this.#offset;
  }
  isDate() {
    return this.#hasDate && !this.#hasTime;
  }
  isTime() {
    return this.#hasTime && !this.#hasDate;
  }
  isValid() {
    return this.#hasDate || this.#hasTime;
  }
  toISOString() {
    let iso = super.toISOString();
    if (this.isDate())
      return iso.slice(0, 10);
    if (this.isTime())
      return iso.slice(11, 23);
    if (this.#offset === null)
      return iso.slice(0, -1);
    if (this.#offset === "Z" || this.#offset === "z")
      return iso;
    let offset = +this.#offset.slice(1, 3) * 60 + +this.#offset.slice(4, 6);
    offset = this.#offset[0] === "-" ? offset : -offset;
    let offsetDate = new Date(this.getTime() - offset * 6e4);
    return offsetDate.toISOString().slice(0, -1) + this.#offset;
  }
  static wrapAsOffsetDateTime(jsDate, offset = "Z") {
    let date = new _TomlDate(jsDate);
    date.#offset = offset;
    return date;
  }
  static wrapAsLocalDateTime(jsDate) {
    let date = new _TomlDate(jsDate);
    date.#offset = null;
    return date;
  }
  static wrapAsLocalDate(jsDate) {
    let date = new _TomlDate(jsDate);
    date.#hasTime = false;
    date.#offset = null;
    return date;
  }
  static wrapAsLocalTime(jsDate) {
    let date = new _TomlDate(jsDate);
    date.#hasDate = false;
    date.#offset = null;
    return date;
  }
};

// node_modules/smol-toml/dist/extract.js
function isDigit(char, base = 10) {
  return base === 16 ? char > 47 && char < 58 || char > 64 && char < 71 || char > 96 && char < 103 : char > 47 && char < 48 + base;
}
function isEndOfValue(char, delim) {
  return char === 32 || char === 9 || char === 10 || char === 13 || // Structure end or next value delimiter
  delim && (char === delim || char === 44) || // Comment
  char === 35;
}
function extractValue(ctx, end) {
  let errPtr = ctx.p;
  let c = ctx.s.charCodeAt(ctx.p);
  if (c === 91 || c === 123) {
    ctx.d-- || TomlError.x("document contains excessively nested structures. aborting.", ctx);
    let value = c === 91 ? parseArray(ctx) : parseInlineTable(ctx);
    ctx.d++;
    return value;
  }
  if (c === 34 || c === 39) {
    return parseString(ctx);
  }
  if (c === 116) {
    if (ctx.s.charCodeAt(++ctx.p) !== 114 || ctx.s.charCodeAt(++ctx.p) !== 117 || ctx.s.charCodeAt(++ctx.p) !== 101)
      TomlError.x("invalid value", ctx, errPtr);
    return ctx.p++, true;
  }
  if (c === 102) {
    if (ctx.s.charCodeAt(++ctx.p) !== 97 || ctx.s.charCodeAt(++ctx.p) !== 108 || ctx.s.charCodeAt(++ctx.p) !== 115 || ctx.s.charCodeAt(++ctx.p) !== 101)
      TomlError.x("invalid value", ctx, errPtr);
    return ctx.p++, false;
  }
  if (c === 43 || c === 45) {
    return parseNumber(ctx, ctx.p, ctx.s.charCodeAt(++ctx.p), 44 - c, end);
  }
  if (ctx.s.charCodeAt(ctx.p + 4) === 45 && ctx.s.charCodeAt(ctx.p + 7) === 45) {
    return parseDate(ctx, c, end);
  }
  if (ctx.s.charCodeAt(ctx.p + 2) === 58) {
    return parseTime(ctx, c, end);
  }
  return parseNumber(ctx, ctx.p, c, 0, end);
}
function parseNumber(ctx, startPtr, startChr, sign, endChr) {
  let c = startChr;
  let state = 0;
  let hasUnderscores = false;
  if (c === 105) {
    if (ctx.s.charCodeAt(++ctx.p) !== 110 || ctx.s.charCodeAt(++ctx.p) !== 102)
      TomlError.x("invalid value", ctx, startPtr);
    return ctx.p++, (sign || 1) / 0;
  }
  if (c === 110) {
    if (ctx.s.charCodeAt(++ctx.p) !== 97 || ctx.s.charCodeAt(++ctx.p) !== 110)
      TomlError.x("invalid value", ctx, startPtr);
    return ctx.p++, NaN;
  }
  if (c === 48) {
    if (++ctx.p >= ctx.s.length || isEndOfValue(c = ctx.s.charCodeAt(ctx.p), endChr))
      return ctx.bi === true ? 0n : 0;
    if (!sign) {
      if (c === 120)
        return parseIntegerBaseN(ctx, startPtr, 16, endChr);
      else if (c === 98)
        return parseIntegerBaseN(ctx, startPtr, 2, endChr);
      else if (c === 111)
        return parseIntegerBaseN(ctx, startPtr, 8, endChr);
    }
    if (c === 46)
      state = 2;
    else if (c === 101 || c === 69)
      state = 4;
    else
      TomlError.x("illegal leading zero", ctx, startPtr);
  } else if (!isDigit(c))
    TomlError.x("invalid value", ctx, startPtr);
  while (++ctx.p < ctx.s.length && (c = ctx.s.charCodeAt(ctx.p), !isEndOfValue(c, endChr))) {
    if (!state)
      state = 1;
    if (c === 95) {
      if (!(state & 1))
        TomlError.x("illegal underscore", ctx);
      state += 11;
      hasUnderscores = true;
    } else if (state === 1 && c === 46)
      state = 2;
    else if ((state === 1 || state === 3) && (c === 101 || c === 69))
      state = 4;
    else if (state === 4 && (c === 43 || c === 45)) {
      state = 6;
    } else if (!isDigit(c))
      TomlError.x(`illegal character in numeric literal`, ctx);
    else if (state > 9)
      state -= 11;
    else if (!(state & 1))
      state++;
  }
  if (!state) {
    let val = (startChr - 48) * (sign || 1);
    return ctx.bi === true ? BigInt(val) : val;
  }
  if (!(state & 1))
    TomlError.x("unfinished numeric value", ctx, startPtr);
  let str = ctx.s.slice(startPtr, ctx.p);
  if (hasUnderscores)
    str = str.replaceAll("_", "");
  return state > 1 ? parseFloat(str) : parseInteger(ctx, str, 10, startPtr);
}
function parseIntegerBaseN(ctx, startPtr, base, endChr) {
  let c, underscore = 1;
  while (++ctx.p < ctx.s.length && (c = ctx.s.charCodeAt(ctx.p), !isEndOfValue(c, endChr))) {
    if (c === 95) {
      if (underscore & 1)
        TomlError.x("illegal underscore", ctx);
      underscore = 3;
    } else if (!isDigit(c, base))
      TomlError.x(`illegal character in numeric literal`, ctx);
    else if (underscore & 1)
      underscore--;
  }
  if (underscore & 1)
    TomlError.x("unfinished numeric value", ctx);
  let str = ctx.s.slice(startPtr + 2, ctx.p);
  if (underscore)
    str = str.replaceAll("_", "");
  return parseInteger(ctx, str, base, startPtr);
}
function parseInteger(ctx, str, base, startPtr) {
  if (ctx.bi !== true)
    int: {
      let val = parseInt(str, base);
      if (!Number.isSafeInteger(val)) {
        if (ctx.bi)
          break int;
        TomlError.x("integer value cannot be represented losslessly", ctx, startPtr);
      }
      return val;
    }
  return base === 10 ? BigInt(str) : BigInt((base === 2 ? "0b" : base === 8 ? "0o" : "0x") + str);
}
function parseDate(ctx, c, endChr) {
  let startPtr = ctx.p++, unsafeSeparator;
  if (!isDigit(c) || !isDigit(ctx.s.charCodeAt(ctx.p++)) || !isDigit(ctx.s.charCodeAt(ctx.p++)) || !isDigit(ctx.s.charCodeAt(ctx.p++))) {
    return parseNumber(ctx, ctx.p = startPtr, c, 0, endChr);
  }
  ctx.p += 5;
  if (!isDigit(ctx.s.charCodeAt(ctx.p++)))
    TomlError.x("invalid date-time: date part is malformed", ctx, startPtr);
  if (ctx.p >= ctx.s.length || ((c = ctx.s.charCodeAt(ctx.p)) !== 32 || (unsafeSeparator = true, !isDigit(ctx.s.charCodeAt(ctx.p + 1)))) && c !== 84 && c !== 116) {
    let t2 = ctx.s.slice(startPtr, ctx.p);
    return readDate(ctx, t2, 3, false, startPtr);
  }
  if (ctx.s.charCodeAt(ctx.p += 3) !== 58)
    TomlError.x("invalid date-time: time part is malformed", ctx, startPtr);
  if (ctx.s.charCodeAt(ctx.p += 3) === 58)
    ctx.p += 3;
  if (ctx.s.charCodeAt(ctx.p) === 46)
    while (isDigit(ctx.s.charCodeAt(++ctx.p)))
      ;
  if (c = ctx.s.charCodeAt(ctx.p)) {
    if (c === 90 || c === 122) {
      let t2 = ctx.s.slice(startPtr, ++ctx.p);
      return readDate(ctx, t2, 1, unsafeSeparator, startPtr, "[+00:00]");
    }
    if (c === 43 || c === 45) {
      let t2 = ctx.s.slice(startPtr, ctx.p += 6);
      return readDate(ctx, t2, 1, unsafeSeparator, startPtr, !ctx.ld && "[" + ctx.s.slice(ctx.p - 6, ctx.p) + "]");
    }
  }
  let t = ctx.s.slice(startPtr, ctx.p);
  return readDate(ctx, t, 2, unsafeSeparator, startPtr);
}
function parseTime(ctx, c, endChr) {
  let start = ctx.p;
  if (!isDigit(c) || !isDigit(ctx.s.charCodeAt(++ctx.p))) {
    return parseNumber(ctx, --ctx.p, c, 0, endChr);
  }
  if (ctx.s.charCodeAt(ctx.p += 4) === 58)
    ctx.p += 3;
  if (ctx.s.charCodeAt(ctx.p) === 46)
    while (isDigit(ctx.s.charCodeAt(++ctx.p)))
      ;
  let t = ctx.s.slice(start, ctx.p);
  return readDate(ctx, t, 4, false, start);
}
function readDate(ctx, str, type, unsafeDelim, errPtr, temporalSuffix) {
  if (ctx.ld) {
    let date = new TomlDate(str, type, unsafeDelim);
    if (!date.isValid())
      TomlError.x("invalid date", ctx, errPtr);
    return date;
  }
  try {
    if (temporalSuffix)
      str += temporalSuffix;
    switch (type) {
      case 1:
        return Temporal.ZonedDateTime.from(str);
      case 2:
        return Temporal.PlainDateTime.from(str);
      case 3:
        return Temporal.PlainDate.from(str);
      case 4:
        return Temporal.PlainTime.from(str);
    }
  } catch (e) {
    TomlError.x(e instanceof Error ? e.message : "" + e, ctx, errPtr);
  }
}

// node_modules/smol-toml/dist/util.js
function skipComment(ctx) {
  for (; ctx.p < ctx.s.length; ctx.p++) {
    let c = ctx.s.charCodeAt(ctx.p);
    if (c === 10)
      break;
    if (c === 13 && ctx.s.charCodeAt(ctx.p + 1) === 10) {
      ctx.p++;
      break;
    }
    if (c < 32 && c !== 9 || c === 127) {
      TomlError.x("control characters are not allowed in comments", ctx);
    }
  }
}
function skipVoid(ctx, banNewLines, banComments) {
  let c;
  while (ctx.p < ctx.s.length) {
    while (ctx.p < ctx.s.length && ((c = ctx.s.charCodeAt(ctx.p)) === 32 || c === 9 || !banNewLines && (c === 10 || c === 13 && ctx.s.charCodeAt(ctx.p + 1) === 10)))
      ctx.p++;
    if (banComments || c !== 35)
      break;
    skipComment(ctx);
  }
}

// node_modules/smol-toml/dist/struct.js
function parseKey(ctx, end = 61) {
  let startPtr;
  let state = 0;
  let parsed = [];
  let sliceStart;
  let c = ctx.s.charCodeAt(startPtr = ctx.p);
  do {
    if (c === end) {
      if (!state)
        TomlError.x("unexpected end of key", ctx);
      if (state === 1)
        parsed.push(ctx.s.slice(sliceStart, ctx.p));
      return ctx.p++, parsed;
    } else if (c === 46) {
      if (!state)
        TomlError.x("illegal empty bare key", ctx);
      if (state === 1)
        parsed.push(ctx.s.slice(sliceStart, ctx.p));
      state = 0;
    } else if (!state && (c === 34 || c === 39)) {
      if (c === ctx.s.charCodeAt(ctx.p + 1) && c === ctx.s.charCodeAt(ctx.p + 2))
        TomlError.x("illegal quoted key: multiline strings are not allowed", ctx);
      parsed.push(parseString(ctx));
      state = 2;
      ctx.p--;
    } else if (c === 32 || c === 9) {
      if (state === 1) {
        parsed.push(ctx.s.slice(sliceStart, ctx.p));
        state = 2;
      }
    } else if (state === 2 || c < 48 && c !== 45 || c > 57 && c < 65 || c > 90 && c < 97 && c !== 95 || c > 122) {
      TomlError.x("illegal character in key", ctx);
    } else if (!state) {
      state = 1;
      sliceStart = ctx.p;
    }
  } while (c = ctx.s.charCodeAt(++ctx.p));
  TomlError.x("incomplete key-value: cannot find end of key", ctx, startPtr);
}
function parseInlineTable(ctx) {
  let startPtr = ctx.p++;
  let res = /* @__PURE__ */ Object.create(null);
  let seen = /* @__PURE__ */ new Set();
  let c;
  while (ctx.p < ctx.s.length) {
    skipVoid(ctx);
    if ((c = ctx.s.charCodeAt(ctx.p)) === 125) {
      ctx.p++;
      return res;
    }
    let k;
    let t = res;
    let hasOwn = false;
    let errPtr = ctx.p;
    let key = parseKey(ctx);
    for (let i = 0; i < key.length; i++) {
      if (i)
        t = hasOwn ? t[k] : t[k] = /* @__PURE__ */ Object.create(null);
      k = key[i];
      if ((hasOwn = Object.hasOwn(t, k)) && (typeof t[k] !== "object" || seen.has(t[k]))) {
        TomlError.x("trying to redefine an already defined value", ctx, errPtr);
      }
      let unsafe = k === "__proto__";
      if (ctx.uk && (unsafe || k === "constructor")) {
        t = ctx.uk !== 1 && TomlError.x("document contains an unsafe property", ctx, errPtr);
        break;
      }
      if (!hasOwn && unsafe) {
        Object.defineProperty(t, k, { enumerable: true, configurable: true, writable: true });
      }
    }
    if (hasOwn) {
      TomlError.x("trying to redefine an already defined value", ctx, errPtr);
    }
    skipVoid(ctx, true, true);
    let value = extractValue(
      ctx,
      125
      /* } */
    );
    if (t && typeof (t[k] = value) === "object")
      seen.add(value);
    skipVoid(ctx);
    if ((c = ctx.s.charCodeAt(ctx.p++)) === 125) {
      return res;
    }
    if (c !== 44)
      TomlError.x("expected comma or end of structure", ctx, ctx.p - 1);
  }
  TomlError.x("unfinished table", ctx, startPtr);
}
function parseArray(ctx) {
  let startPtr = ctx.p++;
  let res = [];
  let c;
  while (ctx.p < ctx.s.length) {
    skipVoid(ctx);
    if ((c = ctx.s.charCodeAt(ctx.p)) === 93) {
      ctx.p++;
      return res;
    }
    res.push(extractValue(
      ctx,
      93
      /* ] */
    ));
    skipVoid(ctx);
    if ((c = ctx.s.charCodeAt(ctx.p++)) === 93) {
      return res;
    }
    if (c !== 44)
      TomlError.x("expected comma or end of structure", ctx, ctx.p - 1);
  }
  TomlError.x("unfinished array", ctx, startPtr);
}

// node_modules/smol-toml/dist/parse.js
function peekTable(ctx, key, table, meta, type) {
  let t = table;
  let m = meta;
  let k;
  let hasOwn = false;
  let state;
  for (let i = 0; i < key.length; i++) {
    if (i) {
      t = hasOwn ? t[k] : t[k] = /* @__PURE__ */ Object.create(null);
      m = (state = m[k]).c;
      if (type === 0 && (state.t === 1 || state.t === 2)) {
        return null;
      }
      if (state.t === 2) {
        let l = t.length - 1;
        t = t[l];
        m = m[l].c;
      }
    }
    k = key[i];
    if ((hasOwn = Object.hasOwn(t, k)) && m[k]?.t === 0 && m[k]?.d) {
      return null;
    }
    if (!hasOwn) {
      let unsafe = k === "__proto__";
      if (ctx.uk && (unsafe || k === "constructor"))
        return false;
      if (unsafe) {
        Object.defineProperty(t, k, { enumerable: true, configurable: true, writable: true });
        Object.defineProperty(m, k, { enumerable: true, configurable: true, writable: true });
      }
      m[k] = {
        t: i < key.length - 1 && type === 2 ? 3 : type,
        d: false,
        i: 0,
        c: /* @__PURE__ */ Object.create(null)
      };
    }
  }
  state = m[k];
  if (state.t !== type && !(type === 1 && state.t === 3)) {
    return null;
  }
  if (type === 2) {
    if (!state.d) {
      state.d = true;
      t[k] = [];
    }
    t[k].push(t = /* @__PURE__ */ Object.create(null));
    state.c[state.i++] = state = { t: 1, d: false, i: 0, c: /* @__PURE__ */ Object.create(null) };
  }
  if (state.d) {
    return null;
  }
  state.d = true;
  if (type === 1) {
    t = hasOwn ? t[k] : t[k] = /* @__PURE__ */ Object.create(null);
  } else if (type === 0 && hasOwn) {
    return null;
  }
  return [k, t, state.c];
}
function validateTablePeek(ctx, peek, ptr) {
  if (peek === null || ctx.uk === 2)
    TomlError.x(peek === null ? "trying to redefine an already defined table or value" : "document contains an unsafe property", ctx, ptr);
}
function parse(toml, options = {}) {
  let ctx = {
    s: toml,
    p: 0,
    d: options.maxDepth ?? 1e3,
    bi: options.integersAsBigInt ?? false,
    ld: options.useLegacyDate ?? true,
    uk: options.unsafeKeyBehaviour === "throw" ? 2 : options.unsafeKeyBehaviour === "drop" ? 1 : 0
  };
  let res = /* @__PURE__ */ Object.create(null);
  let meta = /* @__PURE__ */ Object.create(null);
  let tmp;
  let skipping = false;
  let tbl = res;
  let m = meta;
  if (toml.charCodeAt(0) === 65279)
    ctx.p++;
  skipVoid(ctx);
  while (ctx.p < toml.length) {
    if (toml.charCodeAt(ctx.p) === 91) {
      let isTableArray = toml.charCodeAt(++ctx.p) === 91;
      tmp = ctx.p += +isTableArray;
      skipping = false;
      let k = parseKey(
        ctx,
        93
        /* ] */
      );
      if (isTableArray) {
        if (toml.charCodeAt(ctx.p) !== 93) {
          TomlError.x("expected end of table array declaration", ctx);
        }
        ctx.p++;
      }
      let p = peekTable(
        ctx,
        k,
        res,
        meta,
        isTableArray ? 2 : 1
        /* Type.EXPLICIT */
      );
      if (!p) {
        validateTablePeek(ctx, p, tmp);
        skipping = true;
      } else {
        m = p[2];
        tbl = p[1];
      }
    } else {
      tmp = ctx.p;
      let k = parseKey(ctx);
      let p = peekTable(
        ctx,
        k,
        tbl,
        m,
        0
        /* Type.DOTTED */
      );
      if (!p && !skipping)
        validateTablePeek(ctx, p, tmp);
      skipVoid(ctx, true, true);
      let v = extractValue(ctx, void 0);
      if (p && !skipping)
        p[1][p[0]] = v;
    }
    skipVoid(ctx, true);
    if (ctx.p < toml.length && (tmp = toml.charCodeAt(ctx.p)) !== 10 && (tmp !== 13 || toml.charCodeAt(ctx.p + 1) !== 10)) {
      TomlError.x("each key-value declaration must be followed by an end-of-line", ctx);
    }
    skipVoid(ctx);
  }
  return res;
}

// node_modules/smol-toml/dist/stringify.js
var HAS_WELLFORMED = !!"".isWellFormed;

// src/fs/reader.ts
import fs3 from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import path3 from "node:path";

// src/core/constants.ts
var SCHEMA_VERSION = "1.0.0";
var DEFAULT_SCAN_LIMITS = Object.freeze({
  maxFiles: 1e4,
  maxDepth: 12,
  maxFileSizeBytes: 256 * 1024,
  // 256 KB
  maxDurationMs: 1e4
  // 10 seconds
});
var MAX_ALLOWED_SCAN_LIMITS = Object.freeze({
  maxFiles: 1e5,
  maxDepth: 32,
  maxFileSizeBytes: 2 * 1024 * 1024,
  // 2 MB
  maxDurationMs: 6e4
  // 60 seconds
});
var IGNORED_DIRECTORIES = /* @__PURE__ */ new Set([
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  "dist",
  "build",
  "out",
  ".next",
  ".nuxt",
  ".svelte-kit",
  ".turbo",
  ".cache",
  "coverage",
  "__pycache__",
  ".pytest_cache",
  ".mypy_cache",
  ".ruff_cache",
  ".venv",
  "venv",
  "target",
  "vendor",
  ".idea",
  ".vscode"
]);
var ALLOWED_ENV_TEMPLATE_NAMES = /* @__PURE__ */ new Set([
  ".env.example",
  ".env.sample",
  ".env.template"
]);
var SENSITIVE_FILE_NAMES = /* @__PURE__ */ new Set([
  ".env",
  ".npmrc",
  ".netrc",
  ".pypirc",
  ".dockercfg",
  ".htpasswd",
  ".pgpass",
  "id_rsa",
  "id_dsa",
  "id_ecdsa",
  "id_ed25519",
  "credentials",
  "credentials.json",
  "secrets",
  "secrets.json",
  "secrets.yaml",
  "secrets.yml",
  "service-account.json",
  "kubeconfig"
]);
var SENSITIVE_FILE_EXTENSIONS = /* @__PURE__ */ new Set([
  ".pem",
  ".key",
  ".p12",
  ".pfx",
  ".jks",
  ".keystore",
  ".kdbx",
  ".ovpn",
  ".ppk",
  ".der"
]);
var ALLOWED_METADATA_FILES = /* @__PURE__ */ new Set([
  "package.json",
  "tsconfig.json",
  "jsconfig.json",
  "deno.json",
  "deno.jsonc",
  "bunfig.toml",
  "pyproject.toml",
  "requirements.txt",
  "cargo.toml",
  "go.mod",
  "composer.json",
  "gemfile",
  "pom.xml",
  "build.gradle",
  "build.gradle.kts",
  "settings.gradle",
  "settings.gradle.kts",
  ".nvmrc",
  ".node-version",
  ".python-version",
  // Public documentation files required for static README intelligence (bounded, read-only).
  "readme",
  "readme.md",
  "readme.rst",
  "readme.txt",
  "readme.adoc"
]);
function clampPositiveInteger(value, fallback, max) {
  if (value === void 0 || !Number.isFinite(value)) {
    return fallback;
  }
  const normalized = Math.floor(value);
  if (normalized < 1) {
    return fallback;
  }
  return Math.min(normalized, max);
}
function resolveScanLimits(options = {}) {
  return {
    maxFiles: clampPositiveInteger(
      options.maxFiles,
      DEFAULT_SCAN_LIMITS.maxFiles,
      MAX_ALLOWED_SCAN_LIMITS.maxFiles
    ),
    maxDepth: clampPositiveInteger(
      options.maxDepth,
      DEFAULT_SCAN_LIMITS.maxDepth,
      MAX_ALLOWED_SCAN_LIMITS.maxDepth
    ),
    maxFileSizeBytes: clampPositiveInteger(
      options.maxFileSizeBytes,
      DEFAULT_SCAN_LIMITS.maxFileSizeBytes,
      MAX_ALLOWED_SCAN_LIMITS.maxFileSizeBytes
    ),
    maxDurationMs: clampPositiveInteger(
      options.maxDurationMs,
      DEFAULT_SCAN_LIMITS.maxDurationMs,
      MAX_ALLOWED_SCAN_LIMITS.maxDurationMs
    )
  };
}

// src/fs/guard.ts
import fs2 from "node:fs/promises";
import path2 from "node:path";
function getErrorCode(error) {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = error.code;
    return typeof code === "string" ? code : void 0;
  }
  return void 0;
}
async function validateRepositoryRoot(inputPath) {
  if (typeof inputPath !== "string" || inputPath.trim().length === 0) {
    throw new InvalidRepositoryPathError("Repository path must be a non-empty string.");
  }
  if (inputPath.includes("\0")) {
    throw new InvalidRepositoryPathError("Repository path must not contain null bytes.");
  }
  const resolvedInput = path2.resolve(inputPath);
  let realRoot;
  try {
    realRoot = await fs2.realpath(resolvedInput);
  } catch (error) {
    const code = getErrorCode(error);
    if (code === "ENOENT" || code === "ENOTDIR") {
      throw new MissingDirectoryError(resolvedInput, error);
    }
    if (code === "EACCES" || code === "EPERM") {
      throw new PermissionError(`Permission denied accessing directory: ${resolvedInput}`, resolvedInput, error);
    }
    throw new InvalidRepositoryPathError(
      `Unable to resolve repository path: ${resolvedInput}`,
      resolvedInput,
      error
    );
  }
  let stats;
  try {
    stats = await fs2.stat(realRoot);
  } catch (error) {
    const code = getErrorCode(error);
    if (code === "EACCES" || code === "EPERM") {
      throw new PermissionError(`Permission denied reading directory: ${realRoot}`, realRoot, error);
    }
    throw new InvalidRepositoryPathError(
      `Unable to inspect repository root: ${realRoot}`,
      realRoot,
      error
    );
  }
  if (!stats.isDirectory()) {
    throw new InvalidRepositoryPathError(
      `Repository path is not a directory: ${realRoot}`,
      realRoot
    );
  }
  return realRoot;
}
function isPathInsideRoot(rootPath, candidatePath, options) {
  if (typeof rootPath !== "string" || typeof candidatePath !== "string" || rootPath.includes("\0") || candidatePath.includes("\0")) {
    return false;
  }
  const resolvedRoot = path2.resolve(rootPath);
  const resolvedCandidate = path2.resolve(candidatePath);
  const relative = path2.relative(resolvedRoot, resolvedCandidate);
  if (relative === "") {
    return options?.allowRoot ?? false;
  }
  if (relative === ".." || relative.startsWith(`..${path2.sep}`) || path2.isAbsolute(relative)) {
    return false;
  }
  return true;
}
function toPosixRelativePath(rootPath, targetPath) {
  const relative = path2.relative(path2.resolve(rootPath), path2.resolve(targetPath));
  return relative.split(path2.sep).join("/");
}
function buildIgnoredDirectoriesSet(extra) {
  if (!extra || extra.length === 0) {
    return IGNORED_DIRECTORIES;
  }
  const merged = new Set(IGNORED_DIRECTORIES);
  for (const name of extra) {
    const normalized = name.trim().toLowerCase();
    if (normalized.length > 0) {
      merged.add(normalized);
    }
  }
  return merged;
}
function isIgnoredDirectory(dirName, ignoredDirs = IGNORED_DIRECTORIES) {
  return ignoredDirs.has(path2.basename(dirName).toLowerCase());
}
function isSensitiveFile(fileName) {
  const baseName = path2.basename(fileName).toLowerCase();
  if (baseName.length === 0) {
    return false;
  }
  if (ALLOWED_ENV_TEMPLATE_NAMES.has(baseName)) {
    return false;
  }
  if (SENSITIVE_FILE_NAMES.has(baseName)) {
    return true;
  }
  if (baseName.startsWith(".env.") || baseName.endsWith(".env")) {
    return true;
  }
  if (baseName.startsWith("id_rsa") || baseName.startsWith("id_dsa") || baseName.startsWith("id_ecdsa") || baseName.startsWith("id_ed25519")) {
    return true;
  }
  const ext = path2.extname(baseName);
  if (ext.length > 0 && SENSITIVE_FILE_EXTENSIONS.has(ext)) {
    return true;
  }
  return false;
}
function isAllowedMetadataFile(fileName) {
  const baseName = path2.basename(fileName).toLowerCase();
  if (isSensitiveFile(baseName)) {
    return false;
  }
  return ALLOWED_METADATA_FILES.has(baseName);
}
function isSymbolicLinkEntry(entry) {
  return entry.isSymbolicLink();
}

// src/fs/reader.ts
var UTF8_DECODER = new TextDecoder("utf-8", { fatal: true });
function resolveMaxFileSize(maxFileSizeBytes) {
  if (maxFileSizeBytes === void 0 || !Number.isFinite(maxFileSizeBytes)) {
    return DEFAULT_SCAN_LIMITS.maxFileSizeBytes;
  }
  const normalized = Math.floor(maxFileSizeBytes);
  if (normalized < 1) {
    return DEFAULT_SCAN_LIMITS.maxFileSizeBytes;
  }
  return Math.min(normalized, MAX_ALLOWED_SCAN_LIMITS.maxFileSizeBytes);
}
function getErrorCode2(error) {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = error.code;
    return typeof code === "string" ? code : void 0;
  }
  return void 0;
}
async function readMetadataFile(rootPath, targetPath, options = {}) {
  const validatedRoot = await validateRepositoryRoot(rootPath);
  const maxFileSizeBytes = resolveMaxFileSize(options.maxFileSizeBytes);
  if (typeof targetPath !== "string" || targetPath.trim().length === 0) {
    throw new InvalidMetadataFileError("Metadata file path must be a non-empty string.");
  }
  if (targetPath.includes("\0")) {
    throw new InvalidMetadataFileError("Metadata file path must not contain null bytes.");
  }
  const candidatePath = path3.isAbsolute(targetPath) ? path3.resolve(targetPath) : path3.resolve(validatedRoot, targetPath);
  if (!isPathInsideRoot(validatedRoot, candidatePath)) {
    throw new PathwayError(
      "PATH_OUTSIDE_ROOT",
      `Refused to read file outside repository root: ${targetPath}`,
      { targetPath: candidatePath }
    );
  }
  const fileName = path3.basename(candidatePath);
  if (isSensitiveFile(fileName)) {
    throw new PathwayError(
      "DISALLOWED_FILE",
      `Refused to read sensitive file: ${fileName}`,
      { targetPath: candidatePath }
    );
  }
  if (!isAllowedMetadataFile(fileName)) {
    throw new PathwayError(
      "DISALLOWED_FILE",
      `File is not in the metadata allowlist: ${fileName}`,
      { targetPath: candidatePath }
    );
  }
  let lstats;
  try {
    lstats = await fs3.lstat(candidatePath);
  } catch (error) {
    const code = getErrorCode2(error);
    if (code === "EACCES" || code === "EPERM") {
      throw new PermissionError(
        `Permission denied reading metadata file: ${fileName}`,
        candidatePath,
        error
      );
    }
    throw new InvalidMetadataFileError(
      `Unable to inspect metadata file: ${fileName}`,
      candidatePath,
      error
    );
  }
  if (isSymbolicLinkEntry(lstats)) {
    throw new PathwayError(
      "SYMLINK_REJECTED",
      `Refused to read symbolic link: ${fileName}`,
      { targetPath: candidatePath }
    );
  }
  if (!lstats.isFile()) {
    throw new InvalidMetadataFileError(
      `Target is not a regular file: ${fileName}`,
      candidatePath
    );
  }
  if (lstats.size > maxFileSizeBytes) {
    throw new ScanLimitExceededError(
      "maxFileSizeBytes",
      maxFileSizeBytes,
      `Metadata file exceeds maximum allowed size (${maxFileSizeBytes} bytes): ${fileName}`,
      candidatePath
    );
  }
  let realCandidate;
  try {
    realCandidate = await fs3.realpath(candidatePath);
  } catch (error) {
    throw new InvalidMetadataFileError(
      `Unable to resolve metadata file path: ${fileName}`,
      candidatePath,
      error
    );
  }
  if (!isPathInsideRoot(validatedRoot, realCandidate)) {
    throw new PathwayError(
      "PATH_OUTSIDE_ROOT",
      `Resolved metadata file path is outside repository root: ${fileName}`,
      { targetPath: realCandidate }
    );
  }
  const openFlags = fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0);
  let handle;
  try {
    handle = await fs3.open(realCandidate, openFlags);
  } catch (error) {
    const code = getErrorCode2(error);
    if (code === "ELOOP") {
      throw new PathwayError(
        "SYMLINK_REJECTED",
        `Refused to open symbolic link: ${fileName}`,
        { targetPath: realCandidate, cause: error }
      );
    }
    if (code === "EACCES" || code === "EPERM") {
      throw new PermissionError(
        `Permission denied opening metadata file: ${fileName}`,
        realCandidate,
        error
      );
    }
    throw new InvalidMetadataFileError(
      `Unable to open metadata file: ${fileName}`,
      realCandidate,
      error
    );
  }
  try {
    const fstats = await handle.stat();
    if (!fstats.isFile()) {
      throw new InvalidMetadataFileError(
        `Opened target is not a regular file: ${fileName}`,
        realCandidate
      );
    }
    if (fstats.size > maxFileSizeBytes) {
      throw new ScanLimitExceededError(
        "maxFileSizeBytes",
        maxFileSizeBytes,
        `Metadata file exceeds maximum allowed size (${maxFileSizeBytes} bytes): ${fileName}`,
        realCandidate
      );
    }
    const buffer = Buffer.allocUnsafe(maxFileSizeBytes + 1);
    let totalRead = 0;
    while (totalRead < buffer.length) {
      const { bytesRead } = await handle.read(buffer, totalRead, buffer.length - totalRead, null);
      if (bytesRead === 0) {
        break;
      }
      totalRead += bytesRead;
    }
    if (totalRead > maxFileSizeBytes) {
      throw new ScanLimitExceededError(
        "maxFileSizeBytes",
        maxFileSizeBytes,
        `Metadata file grew beyond maximum allowed size (${maxFileSizeBytes} bytes): ${fileName}`,
        realCandidate
      );
    }
    try {
      return UTF8_DECODER.decode(buffer.subarray(0, totalRead));
    } catch (error) {
      throw new InvalidMetadataFileError(
        `Metadata file contains invalid UTF-8 encoding: ${fileName}`,
        realCandidate,
        error
      );
    }
  } finally {
    await handle.close();
  }
}

// src/analyzers/io.ts
async function readContextText(context, relativePath) {
  if (context.readMetadataText !== void 0) {
    return context.readMetadataText(relativePath);
  }
  return readMetadataFile(context.rootPath, relativePath, {
    maxFileSizeBytes: context.limits.maxFileSizeBytes
  });
}
async function readContextJson(context, relativePath) {
  const contents = await readContextText(context, relativePath);
  try {
    return JSON.parse(contents);
  } catch (error) {
    throw new InvalidMetadataFileError(
      `Malformed JSON in metadata file: ${relativePath}`,
      relativePath,
      error
    );
  }
}

// src/analyzers/dependencies.ts
var MAX_LISTED_DEPENDENCY_NAMES = 200;
var LOCKFILE_TO_MANAGER = [
  { file: "package-lock.json", manager: "npm", ecosystem: "node" },
  { file: "npm-shrinkwrap.json", manager: "npm", ecosystem: "node" },
  { file: "pnpm-lock.yaml", manager: "pnpm", ecosystem: "node" },
  { file: "yarn.lock", manager: "Yarn", ecosystem: "node" },
  { file: "bun.lock", manager: "Bun", ecosystem: "node" },
  { file: "bun.lockb", manager: "Bun", ecosystem: "node" },
  { file: "poetry.lock", manager: "Poetry", ecosystem: "python" },
  { file: "uv.lock", manager: "uv", ecosystem: "python" },
  { file: "cargo.lock", manager: "Cargo", ecosystem: "rust" },
  { file: "go.sum", manager: "Go modules", ecosystem: "go" }
];
var KNOWN_MANIFEST_NAMES = /* @__PURE__ */ new Set([
  "package.json",
  "requirements.txt",
  "pyproject.toml",
  "cargo.toml",
  "go.mod",
  "composer.json",
  "gemfile",
  "pom.xml",
  "build.gradle",
  "build.gradle.kts",
  "deno.json",
  "deno.jsonc"
]);
function capNames(names) {
  const sorted = [...new Set(names)].sort((a, b) => a.localeCompare(b));
  if (sorted.length <= MAX_LISTED_DEPENDENCY_NAMES) {
    return { list: sorted, truncated: false };
  }
  return { list: sorted.slice(0, MAX_LISTED_DEPENDENCY_NAMES), truncated: true };
}
function parsePackageJson(raw) {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { deps: [], devDeps: [] };
  }
  const record = raw;
  const getKeys = (field) => {
    const val = record[field];
    if (typeof val === "object" && val !== null && !Array.isArray(val)) {
      return Object.keys(val);
    }
    return [];
  };
  return {
    deps: [...getKeys("dependencies"), ...getKeys("peerDependencies"), ...getKeys("optionalDependencies")],
    devDeps: getKeys("devDependencies")
  };
}
function parseRequirementsTxt(text) {
  const deps = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith("#") || line.startsWith("-")) {
      continue;
    }
    if (line.includes("://") || line.includes("@")) {
      continue;
    }
    const match = /^([A-Za-z0-9][A-Za-z0-9._-]*)/.exec(line);
    if (match?.[1] !== void 0) {
      deps.push(match[1]);
    }
  }
  return { deps };
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function extractPep508PackageName(entry) {
  if (typeof entry !== "string") {
    return void 0;
  }
  const trimmed = entry.trim();
  if (trimmed.length === 0 || trimmed.includes("://") || trimmed.includes("@")) {
    return void 0;
  }
  const match = /^([A-Za-z0-9][A-Za-z0-9._-]*)/.exec(trimmed);
  return match?.[1];
}
function parsePyprojectToml(text) {
  let parsed;
  try {
    const raw = parse(text);
    parsed = isRecord(raw) ? raw : {};
  } catch {
    throw new InvalidMetadataFileError("Invalid TOML syntax in pyproject.toml.");
  }
  const deps = [];
  const devDeps = [];
  const project = isRecord(parsed["project"]) ? parsed["project"] : void 0;
  const isPep621 = project !== void 0;
  if (project !== void 0) {
    const projectDeps = project["dependencies"];
    if (Array.isArray(projectDeps)) {
      for (const item of projectDeps) {
        const name = extractPep508PackageName(item);
        if (name !== void 0) {
          deps.push(name);
        }
      }
    }
    const optionalDeps = project["optional-dependencies"];
    if (isRecord(optionalDeps)) {
      for (const groupValues of Object.values(optionalDeps)) {
        if (Array.isArray(groupValues)) {
          for (const item of groupValues) {
            const name = extractPep508PackageName(item);
            if (name !== void 0) {
              devDeps.push(name);
            }
          }
        }
      }
    }
  }
  const tool = isRecord(parsed["tool"]) ? parsed["tool"] : void 0;
  const uv = tool !== void 0 && isRecord(tool["uv"]) ? tool["uv"] : void 0;
  const isUv = uv !== void 0;
  const poetry = tool !== void 0 && isRecord(tool["poetry"]) ? tool["poetry"] : void 0;
  const isPoetry = poetry !== void 0;
  if (poetry !== void 0) {
    const poetryDeps = poetry["dependencies"];
    if (isRecord(poetryDeps)) {
      for (const key of Object.keys(poetryDeps)) {
        if (key.toLowerCase() !== "python") {
          deps.push(key);
        }
      }
    }
    const poetryDevDeps = poetry["dev-dependencies"];
    if (isRecord(poetryDevDeps)) {
      for (const key of Object.keys(poetryDevDeps)) {
        devDeps.push(key);
      }
    }
    const poetryGroups = poetry["group"];
    if (isRecord(poetryGroups)) {
      for (const group of Object.values(poetryGroups)) {
        if (isRecord(group) && isRecord(group["dependencies"])) {
          for (const key of Object.keys(group["dependencies"])) {
            devDeps.push(key);
          }
        }
      }
    }
  }
  return { deps, devDeps, isPoetry, isUv, isPep621 };
}
function addRecordKeys(source, target) {
  if (!isRecord(source)) {
    return;
  }
  for (const key of Object.keys(source)) {
    if (key.length > 0) {
      target.push(key);
    }
  }
}
function parseCargoToml(text) {
  let parsed;
  try {
    const raw = parse(text);
    parsed = isRecord(raw) ? raw : {};
  } catch {
    throw new InvalidMetadataFileError("Invalid TOML syntax in Cargo.toml.");
  }
  const deps = [];
  const devDeps = [];
  addRecordKeys(parsed["dependencies"], deps);
  addRecordKeys(parsed["dev-dependencies"], devDeps);
  addRecordKeys(parsed["build-dependencies"], devDeps);
  const targets = parsed["target"];
  if (isRecord(targets)) {
    for (const targetEntry of Object.values(targets)) {
      if (!isRecord(targetEntry)) {
        continue;
      }
      addRecordKeys(targetEntry["dependencies"], deps);
      addRecordKeys(targetEntry["dev-dependencies"], devDeps);
      addRecordKeys(targetEntry["build-dependencies"], devDeps);
    }
  }
  const workspaceTable = isRecord(parsed["workspace"]) ? parsed["workspace"] : void 0;
  const isWorkspace = workspaceTable !== void 0;
  const hasRootPackage = isRecord(parsed["package"]);
  const hasWorkspacePackage = workspaceTable !== void 0 && isRecord(workspaceTable["package"]);
  const rawMembers = workspaceTable?.["members"];
  const memberPatterns = Array.isArray(rawMembers) ? rawMembers.filter((m) => typeof m === "string" && m.trim().length > 0) : [];
  return { deps, devDeps, isWorkspace, hasRootPackage, hasWorkspacePackage, memberPatterns };
}
function parseGoMod(text) {
  const deps = [];
  let inRequireBlock = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const withoutComment = rawLine.split("//")[0]?.trim() ?? "";
    if (withoutComment.length === 0) {
      continue;
    }
    if (inRequireBlock) {
      if (withoutComment === ")") {
        inRequireBlock = false;
        continue;
      }
      const parts = withoutComment.split(/\s+/);
      if (parts[0] !== void 0) {
        deps.push(parts[0]);
      }
      continue;
    }
    if (/^require\s*\($/.test(withoutComment)) {
      inRequireBlock = true;
      continue;
    }
    const singleMatch = /^require\s+(\S+)\s+\S+/.exec(withoutComment);
    if (singleMatch?.[1] !== void 0) {
      deps.push(singleMatch[1]);
    }
  }
  if (inRequireBlock) {
    throw new InvalidMetadataFileError("Unclosed require block in go.mod.");
  }
  return { deps };
}
function getSafeManifestErrorMessage(manifestPath, error) {
  if (error instanceof PathwayError) {
    return error.message;
  }
  return `Unable to read or parse ${manifestPath}.`;
}
function recordManifestParseError(parsedManifests, findings, options) {
  const message = getSafeManifestErrorMessage(options.manifestPath, options.error);
  parsedManifests.push({
    path: options.manifestPath,
    ecosystem: options.ecosystem,
    parseMode: options.parseMode,
    dependencyCount: 0,
    devDependencyCount: 0,
    dependencies: [],
    devDependencies: [],
    truncatedNames: false,
    parseError: message
  });
  findings.push({
    id: options.id,
    severity: "warning",
    category: "dependencies",
    title: `Could not parse ${options.manifestPath}`,
    message,
    relativePath: options.manifestPath
  });
}
var dependenciesAnalyzer = {
  id: "dependencies",
  name: "Dependency and Package Manager Analyzer",
  async analyze(context) {
    const rootFilesByLower = new Map(
      context.entries.filter((e) => e.type === "file" && e.depth === 1).map((e) => [e.name.toLowerCase(), e.relativePath])
    );
    const manifests = [];
    for (const [lower, relPath] of rootFilesByLower.entries()) {
      if (KNOWN_MANIFEST_NAMES.has(lower)) {
        manifests.push(relPath);
      }
    }
    manifests.sort((a, b) => a.localeCompare(b));
    const lockfiles = [];
    const detectedManagers = /* @__PURE__ */ new Set();
    const jsLockManagers = /* @__PURE__ */ new Set();
    const pythonManagers = /* @__PURE__ */ new Set();
    const metadataStandards = /* @__PURE__ */ new Set();
    for (const spec of LOCKFILE_TO_MANAGER) {
      const relPath = rootFilesByLower.get(spec.file);
      if (relPath !== void 0) {
        lockfiles.push(relPath);
        detectedManagers.add(spec.manager);
        if (spec.ecosystem === "node") {
          jsLockManagers.add(spec.manager);
        } else if (spec.ecosystem === "python") {
          pythonManagers.add(spec.manager);
        }
      }
    }
    lockfiles.sort((a, b) => a.localeCompare(b));
    if (rootFilesByLower.has("pnpm-workspace.yaml")) {
      detectedManagers.add("pnpm");
      jsLockManagers.add("pnpm");
    }
    const parsedManifests = [];
    const findings = [];
    const pkgPath = rootFilesByLower.get("package.json");
    if (pkgPath !== void 0) {
      if (jsLockManagers.size === 0) {
        detectedManagers.add("npm (inferred)");
      }
      try {
        const raw = await readContextJson(context, pkgPath);
        const { deps, devDeps } = parsePackageJson(raw);
        const cappedDeps = capNames(deps);
        const cappedDev = capNames(devDeps);
        parsedManifests.push({
          path: pkgPath,
          ecosystem: "node",
          parseMode: "json",
          dependencyCount: new Set(deps).size,
          devDependencyCount: new Set(devDeps).size,
          dependencies: cappedDeps.list,
          devDependencies: cappedDev.list,
          truncatedNames: cappedDeps.truncated || cappedDev.truncated
        });
      } catch (error) {
        recordManifestParseError(parsedManifests, findings, {
          id: "deps-package-json-parse-error",
          manifestPath: pkgPath,
          ecosystem: "node",
          parseMode: "json",
          error
        });
      }
    }
    const reqPath = rootFilesByLower.get("requirements.txt");
    if (reqPath !== void 0) {
      detectedManagers.add("pip");
      try {
        const text = await readContextText(context, reqPath);
        const { deps } = parseRequirementsTxt(text);
        const capped = capNames(deps);
        parsedManifests.push({
          path: reqPath,
          ecosystem: "python",
          parseMode: "line-parser",
          dependencyCount: new Set(deps).size,
          devDependencyCount: 0,
          dependencies: capped.list,
          devDependencies: [],
          truncatedNames: capped.truncated
        });
      } catch (error) {
        recordManifestParseError(parsedManifests, findings, {
          id: "deps-requirements-txt-parse-error",
          manifestPath: reqPath,
          ecosystem: "python",
          parseMode: "line-parser",
          error
        });
      }
    }
    const pyprojectPath = rootFilesByLower.get("pyproject.toml");
    if (pyprojectPath !== void 0) {
      try {
        const text = await readContextText(context, pyprojectPath);
        const { deps, devDeps, isPoetry, isUv, isPep621 } = parsePyprojectToml(text);
        if (isPep621) {
          metadataStandards.add("PEP 621");
        }
        if (isPoetry) {
          detectedManagers.add("Poetry");
          pythonManagers.add("Poetry");
        }
        if (isUv) {
          detectedManagers.add("uv");
          pythonManagers.add("uv");
        }
        if (!isPoetry && !isUv && !pythonManagers.has("uv") && !pythonManagers.has("Poetry") && !detectedManagers.has("pip")) {
          detectedManagers.add("pip");
        }
        const cappedDeps = capNames(deps);
        const cappedDev = capNames(devDeps);
        parsedManifests.push({
          path: pyprojectPath,
          ecosystem: "python",
          parseMode: "toml",
          dependencyCount: new Set(deps).size,
          devDependencyCount: new Set(devDeps).size,
          dependencies: cappedDeps.list,
          devDependencies: cappedDev.list,
          truncatedNames: cappedDeps.truncated || cappedDev.truncated
        });
      } catch (error) {
        recordManifestParseError(parsedManifests, findings, {
          id: "deps-pyproject-toml-parse-error",
          manifestPath: pyprojectPath,
          ecosystem: "python",
          parseMode: "toml",
          error
        });
      }
    }
    let cargoWorkspace;
    const cargoPath = rootFilesByLower.get("cargo.toml");
    if (cargoPath !== void 0) {
      detectedManagers.add("Cargo");
      try {
        const text = await readContextText(context, cargoPath);
        const {
          deps,
          devDeps,
          isWorkspace,
          hasRootPackage,
          hasWorkspacePackage,
          memberPatterns
        } = parseCargoToml(text);
        if (isWorkspace) {
          const discoveredMemberManifestCount = context.entries.filter(
            (e) => e.type === "file" && e.depth > 1 && e.name.toLowerCase() === "cargo.toml"
          ).length;
          cargoWorkspace = {
            isWorkspace: true,
            hasRootPackage,
            hasWorkspacePackage,
            memberPatterns,
            discoveredMemberManifestCount
          };
        }
        const cappedDeps = capNames(deps);
        const cappedDev = capNames(devDeps);
        parsedManifests.push({
          path: cargoPath,
          ecosystem: "rust",
          parseMode: "toml",
          dependencyCount: new Set(deps).size,
          devDependencyCount: new Set(devDeps).size,
          dependencies: cappedDeps.list,
          devDependencies: cappedDev.list,
          truncatedNames: cappedDeps.truncated || cappedDev.truncated
        });
      } catch (error) {
        recordManifestParseError(parsedManifests, findings, {
          id: "deps-cargo-toml-parse-error",
          manifestPath: cargoPath,
          ecosystem: "rust",
          parseMode: "toml",
          error
        });
      }
    }
    const goModPath = rootFilesByLower.get("go.mod");
    if (goModPath !== void 0) {
      detectedManagers.add("Go modules");
      try {
        const text = await readContextText(context, goModPath);
        const { deps } = parseGoMod(text);
        const capped = capNames(deps);
        parsedManifests.push({
          path: goModPath,
          ecosystem: "go",
          parseMode: "line-parser",
          dependencyCount: new Set(deps).size,
          devDependencyCount: 0,
          dependencies: capped.list,
          devDependencies: [],
          truncatedNames: capped.truncated
        });
      } catch (error) {
        recordManifestParseError(parsedManifests, findings, {
          id: "deps-go-mod-parse-error",
          manifestPath: goModPath,
          ecosystem: "go",
          parseMode: "line-parser",
          error
        });
      }
    }
    const ambiguousJsPackageManagers = jsLockManagers.size > 1;
    if (ambiguousJsPackageManagers) {
      const managers = [...jsLockManagers].sort((a, b) => a.localeCompare(b));
      findings.push({
        id: "deps-ambiguous-js-package-manager",
        severity: "warning",
        category: "dependencies",
        title: "Multiple JavaScript package manager indicators found",
        message: `Found conflicting indicators for: ${managers.join(", ")}. Verify which package manager is canonical before installing dependencies.`,
        recommendation: "Keep only one JavaScript lockfile for the repository unless intentionally documented."
      });
    }
    const ambiguousPythonPackageManagers = pythonManagers.size > 1;
    if (ambiguousPythonPackageManagers) {
      const managers = [...pythonManagers].sort((a, b) => a.localeCompare(b));
      findings.push({
        id: "deps-ambiguous-python-package-manager",
        severity: "warning",
        category: "dependencies",
        title: "Multiple Python package manager indicators found",
        message: `Found conflicting indicators for: ${managers.join(", ")}. Verify which Python package manager is canonical before installing dependencies.`,
        recommendation: "Keep only one Python lockfile/tool configuration unless intentionally documented."
      });
    }
    const summary = {
      packageManagers: [...detectedManagers].sort((a, b) => a.localeCompare(b)),
      manifests,
      lockfiles,
      ambiguousJsPackageManagers,
      ...ambiguousPythonPackageManagers ? { ambiguousPythonPackageManagers: true } : {},
      ...metadataStandards.size > 0 ? { metadataStandards: [...metadataStandards].sort((a, b) => a.localeCompare(b)) } : {},
      ...cargoWorkspace !== void 0 ? { workspace: cargoWorkspace } : {},
      parsedManifests
    };
    return {
      findings,
      metadata: { dependencies: summary }
    };
  }
};

// src/analyzers/docs.ts
var README_NAMES = /* @__PURE__ */ new Set(["readme", "readme.md", "readme.rst", "readme.txt", "readme.adoc"]);
var LICENSE_NAMES = /* @__PURE__ */ new Set(["license", "license.md", "license.txt", "copying", "copying.md"]);
var CONTRIBUTING_PATHS = /* @__PURE__ */ new Set(["contributing", "contributing.md", ".github/contributing.md"]);
var CODE_OF_CONDUCT_PATHS = /* @__PURE__ */ new Set([
  "code_of_conduct",
  "code_of_conduct.md",
  ".github/code_of_conduct.md"
]);
var SECURITY_PATHS = /* @__PURE__ */ new Set(["security", "security.md", ".github/security.md"]);
var TEST_DIR_NAMES2 = /* @__PURE__ */ new Set(["test", "tests", "__tests__", "spec", "specs"]);
var docsAnalyzer = {
  id: "docs",
  name: "Documentation and Onboarding Essentials Analyzer",
  analyze(context) {
    let readme = false;
    let license = false;
    let contributing = false;
    let codeOfConduct = false;
    let security = false;
    let ciWorkflows = false;
    let tests = false;
    let envExample = false;
    for (const entry of context.entries) {
      const lowerRel = entry.relativePath.toLowerCase();
      const lowerName = entry.name.toLowerCase();
      if (entry.type === "directory") {
        if (entry.depth === 1 && TEST_DIR_NAMES2.has(lowerName)) {
          tests = true;
        }
        continue;
      }
      if (entry.depth === 1 && README_NAMES.has(lowerName)) {
        readme = true;
      }
      if (entry.depth === 1 && LICENSE_NAMES.has(lowerName)) {
        license = true;
      }
      if (CONTRIBUTING_PATHS.has(lowerRel)) {
        contributing = true;
      }
      if (CODE_OF_CONDUCT_PATHS.has(lowerRel)) {
        codeOfConduct = true;
      }
      if (SECURITY_PATHS.has(lowerRel)) {
        security = true;
      }
      if (lowerRel.startsWith(".github/workflows/") && (lowerName.endsWith(".yml") || lowerName.endsWith(".yaml"))) {
        ciWorkflows = true;
      }
      if (entry.depth === 1 && ALLOWED_ENV_TEMPLATE_NAMES.has(lowerName)) {
        envExample = true;
      }
      if (!tests && /\.(test|spec)\.[a-z0-9]+$/i.test(lowerName)) {
        tests = true;
      }
    }
    const checks = [
      { label: "README", present: readme },
      { label: "LICENSE", present: license },
      { label: "CONTRIBUTING", present: contributing },
      { label: "CODE_OF_CONDUCT", present: codeOfConduct },
      { label: "SECURITY", present: security },
      { label: "CI workflows", present: ciWorkflows },
      { label: "Tests", present: tests },
      { label: ".env.example", present: envExample }
    ];
    const present = checks.filter((c) => c.present).map((c) => c.label);
    const missing = checks.filter((c) => !c.present).map((c) => c.label);
    const summary = {
      readme,
      license,
      contributing,
      codeOfConduct,
      security,
      ciWorkflows,
      tests,
      envExample,
      present,
      missing
    };
    const findings = [];
    if (!readme) {
      findings.push({
        id: "docs-missing-readme",
        severity: "warning",
        category: "documentation",
        title: "README file missing",
        message: "No root README file was detected.",
        recommendation: "Add a README.md describing the project purpose, setup, and usage."
      });
    }
    if (!license) {
      findings.push({
        id: "docs-missing-license",
        severity: "info",
        category: "documentation",
        title: "LICENSE file missing",
        message: "No root LICENSE file was detected.",
        recommendation: "Add a LICENSE file so contributors know how the code can be used."
      });
    }
    if (!contributing) {
      findings.push({
        id: "docs-missing-contributing",
        severity: "info",
        category: "documentation",
        title: "CONTRIBUTING guide missing",
        message: "No CONTRIBUTING guide was detected.",
        recommendation: "Add CONTRIBUTING.md to help new contributors get started."
      });
    }
    return {
      findings,
      metadata: { docs: summary }
    };
  }
};

// src/analyzers/languages.ts
import path4 from "node:path";
var NON_SOURCE_DIR_SEGMENTS = /* @__PURE__ */ new Set([
  "tests",
  "test",
  "__tests__",
  "__fixtures__",
  "fixtures",
  "fixture",
  "playground",
  "playgrounds",
  "examples",
  "example",
  "docs",
  "doc",
  "e2e",
  "bench",
  "benchmarks",
  "generated",
  "dist",
  "build",
  "vendor",
  "node_modules"
]);
function isNonSourceRelativePath(relativePath) {
  const segments = relativePath.toLowerCase().split("/").slice(0, -1);
  return segments.some((seg) => NON_SOURCE_DIR_SEGMENTS.has(seg));
}
var EXTENSION_LANGUAGE_MAP = {
  ".js": "JavaScript",
  ".mjs": "JavaScript",
  ".cjs": "JavaScript",
  ".jsx": "JavaScript",
  ".ts": "TypeScript",
  ".mts": "TypeScript",
  ".cts": "TypeScript",
  ".tsx": "TypeScript",
  ".py": "Python",
  ".pyi": "Python",
  ".pyw": "Python",
  ".java": "Java",
  ".c": "C",
  ".h": "C",
  ".cpp": "C++",
  ".cc": "C++",
  ".cxx": "C++",
  ".hpp": "C++",
  ".hh": "C++",
  ".hxx": "C++",
  ".cs": "C#",
  ".go": "Go",
  ".rs": "Rust",
  ".php": "PHP",
  ".phtml": "PHP",
  ".rb": "Ruby",
  ".rake": "Ruby",
  ".swift": "Swift",
  ".kt": "Kotlin",
  ".kts": "Kotlin",
  ".html": "HTML",
  ".htm": "HTML",
  ".css": "CSS",
  ".scss": "CSS",
  ".sass": "CSS",
  ".less": "CSS",
  ".sh": "Shell",
  ".bash": "Shell",
  ".zsh": "Shell",
  ".fish": "Shell",
  ".ps1": "Shell"
};
var SPECIAL_FILENAME_LANGUAGE_MAP = {
  gemfile: "Ruby",
  rakefile: "Ruby"
};
var BUILD_FILE_NAMES = /* @__PURE__ */ new Set(["makefile", "gnumakefile"]);
var JS_FRAMEWORK_DEPS = [
  { dep: "next", name: "Next.js" },
  { dep: "react", name: "React" },
  { dep: "vue", name: "Vue" },
  { dep: "@angular/core", name: "Angular" },
  { dep: "express", name: "Express" }
];
var PYTHON_FRAMEWORK_DEPS = [
  { dep: "fastapi", name: "FastAPI" },
  { dep: "django", name: "Django" },
  { dep: "flask", name: "Flask" }
];
function detectLanguageForFile(fileName) {
  const lower = fileName.toLowerCase();
  const special = SPECIAL_FILENAME_LANGUAGE_MAP[lower];
  if (special !== void 0) {
    return special;
  }
  const ext = path4.extname(lower);
  if (ext.length === 0) {
    return void 0;
  }
  return EXTENSION_LANGUAGE_MAP[ext];
}
function collectPackageJsonDeps(raw) {
  const deps = /* @__PURE__ */ new Set();
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return deps;
  }
  const record = raw;
  for (const field of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
    const group = record[field];
    if (typeof group === "object" && group !== null && !Array.isArray(group)) {
      for (const name of Object.keys(group)) {
        deps.add(name.toLowerCase());
      }
    }
  }
  return deps;
}
function extractPythonDepNamesFromText(text) {
  const names = /* @__PURE__ */ new Set();
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith("#") || line.startsWith("-")) {
      continue;
    }
    if (line.includes("://") || line.includes("@")) {
      continue;
    }
    const match = /^([A-Za-z0-9][A-Za-z0-9._-]*)/.exec(line);
    if (match?.[1] !== void 0) {
      names.add(match[1].toLowerCase());
    }
  }
  return names;
}
function extractPythonDepNamesFromPyproject(text) {
  const names = /* @__PURE__ */ new Set();
  const lines = text.split(/\r?\n/);
  let currentSection = "";
  let inProjectDependenciesArray = false;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith("#")) {
      continue;
    }
    const sectionMatch = /^\[([^\]]+)\]$/.exec(line);
    if (sectionMatch?.[1] !== void 0) {
      currentSection = sectionMatch[1].trim().toLowerCase();
      inProjectDependenciesArray = false;
      continue;
    }
    if (currentSection === "project") {
      if (/^dependencies\s*=\s*\[/.test(line)) {
        inProjectDependenciesArray = !line.includes("]");
        for (const match of line.matchAll(/["']([A-Za-z0-9][A-Za-z0-9._-]*)/g)) {
          if (match[1] !== void 0) {
            names.add(match[1].toLowerCase());
          }
        }
        continue;
      }
      if (inProjectDependenciesArray) {
        for (const match of line.matchAll(/["']([A-Za-z0-9][A-Za-z0-9._-]*)/g)) {
          if (match[1] !== void 0) {
            names.add(match[1].toLowerCase());
          }
        }
        if (line.includes("]")) {
          inProjectDependenciesArray = false;
        }
      }
      continue;
    }
    if (currentSection === "tool.poetry.dependencies" || /^tool\.poetry\.group\.[^.]+\.dependencies$/.test(currentSection)) {
      const keyMatch = /^([A-Za-z0-9][A-Za-z0-9._-]*)\s*=/.exec(line);
      if (keyMatch?.[1] !== void 0 && keyMatch[1].toLowerCase() !== "python") {
        names.add(keyMatch[1].toLowerCase());
      }
    }
  }
  return names;
}
var languagesAnalyzer = {
  id: "languages",
  name: "Language and Framework Analyzer",
  async analyze(context) {
    const counts = /* @__PURE__ */ new Map();
    const sourceCounts = /* @__PURE__ */ new Map();
    const buildSystemIndicators = /* @__PURE__ */ new Set();
    let totalRecognizedFiles = 0;
    let totalSourceFiles = 0;
    for (const entry of context.entries) {
      if (entry.type !== "file") {
        continue;
      }
      if (BUILD_FILE_NAMES.has(entry.name.toLowerCase())) {
        buildSystemIndicators.add("Makefile");
        continue;
      }
      const language = detectLanguageForFile(entry.name);
      if (language === void 0) {
        continue;
      }
      counts.set(language, (counts.get(language) ?? 0) + 1);
      totalRecognizedFiles += 1;
      if (!isNonSourceRelativePath(entry.relativePath)) {
        sourceCounts.set(language, (sourceCounts.get(language) ?? 0) + 1);
        totalSourceFiles += 1;
      }
    }
    const languages = [...counts.entries()].sort((a, b) => b[1] !== a[1] ? b[1] - a[1] : a[0].localeCompare(b[0])).map(([language, fileCount]) => ({
      language,
      fileCount,
      percentage: totalRecognizedFiles > 0 ? Math.round(fileCount / totalRecognizedFiles * 1e3) / 10 : 0
    }));
    const useSourceCounts = totalSourceFiles >= 3 && totalRecognizedFiles > 0 && totalSourceFiles / totalRecognizedFiles >= 0.1;
    const rankedSource = [...sourceCounts.entries()].sort(
      (a, b) => b[1] !== a[1] ? b[1] - a[1] : a[0].localeCompare(b[0])
    );
    const primaryLanguage = useSourceCounts ? rankedSource[0]?.[0] : languages[0]?.language;
    const primaryLanguageBasis = primaryLanguage !== void 0 ? useSourceCounts ? "source-directories" : "all-files-fallback" : void 0;
    const primaryLanguageNote = primaryLanguage !== void 0 ? useSourceCounts ? primaryLanguage !== languages[0]?.language ? `Primary language "${primaryLanguage}" derived from ${totalSourceFiles} source file(s), excluding test/fixture/playground/docs directories (raw file count is led by "${languages[0]?.language}").` : `Primary language "${primaryLanguage}" derived from ${totalSourceFiles} source file(s) outside test/fixture/playground/docs directories.` : `Primary language "${primaryLanguage}" derived from all ${totalRecognizedFiles} recognized file(s) (insufficient non-fixture source files for weighted classification).` : void 0;
    const frameworks = [];
    const seenFrameworks = /* @__PURE__ */ new Set();
    const addFramework = (indicator) => {
      if (!seenFrameworks.has(indicator.name)) {
        seenFrameworks.add(indicator.name);
        frameworks.push(indicator);
      }
    };
    const filesByLowerPath = new Map(
      context.entries.filter((e) => e.type === "file" && e.isAllowedMetadata).map((e) => [e.relativePath.toLowerCase(), e.relativePath])
    );
    const rootPackageJson = filesByLowerPath.get("package.json");
    if (rootPackageJson !== void 0) {
      try {
        const rawPkg = await readContextJson(context, rootPackageJson);
        const deps = collectPackageJsonDeps(rawPkg);
        for (const candidate of JS_FRAMEWORK_DEPS) {
          if (deps.has(candidate.dep)) {
            addFramework({
              name: candidate.name,
              source: rootPackageJson,
              evidence: `Listed in ${rootPackageJson} dependencies (${candidate.dep})`
            });
          }
        }
      } catch {
      }
    }
    const rootPyproject = filesByLowerPath.get("pyproject.toml");
    if (rootPyproject !== void 0) {
      try {
        const text = await readContextText(context, rootPyproject);
        const deps = extractPythonDepNamesFromPyproject(text);
        for (const candidate of PYTHON_FRAMEWORK_DEPS) {
          if (deps.has(candidate.dep)) {
            addFramework({
              name: candidate.name,
              source: rootPyproject,
              evidence: `Listed in ${rootPyproject} dependencies (${candidate.dep})`
            });
          }
        }
      } catch {
      }
    }
    const rootRequirements = filesByLowerPath.get("requirements.txt");
    if (rootRequirements !== void 0) {
      try {
        const text = await readContextText(context, rootRequirements);
        const deps = extractPythonDepNamesFromText(text);
        for (const candidate of PYTHON_FRAMEWORK_DEPS) {
          if (deps.has(candidate.dep)) {
            addFramework({
              name: candidate.name,
              source: rootRequirements,
              evidence: `Listed in ${rootRequirements} (${candidate.dep})`
            });
          }
        }
      } catch {
      }
    }
    const summary = {
      languages,
      totalRecognizedFiles,
      ...primaryLanguage !== void 0 ? { primaryLanguage } : {},
      ...primaryLanguageBasis !== void 0 ? { primaryLanguageBasis } : {},
      ...primaryLanguageNote !== void 0 ? { primaryLanguageNote } : {},
      frameworks,
      buildSystemIndicators: [...buildSystemIndicators].sort((a, b) => a.localeCompare(b)),
      disclaimer: "Framework detections are static indicators from allowlisted metadata files, not guaranteed proof of runtime usage."
    };
    const findings = [];
    if (frameworks.length > 0) {
      findings.push({
        id: "languages-framework-indicators",
        severity: "info",
        category: "languages",
        title: "Framework indicators detected",
        message: `Static metadata indicators found for: ${frameworks.map((f) => f.name).join(", ")}. These are indicators, not guaranteed proof of runtime usage.`
      });
    }
    return {
      findings,
      metadata: { languages: summary }
    };
  }
};

// src/analyzers/onboarding.ts
function statusFor(score, maxScore, hasWarning = false) {
  if (hasWarning) return "needs-attention";
  if (score >= maxScore) return "complete";
  if (score === 0) return "missing";
  return "partial";
}
function buildRoadmap(input) {
  const steps = [];
  let stepNumber = 1;
  const push = (title, description, available, evidence) => {
    steps.push({
      step: stepNumber,
      title,
      description,
      available,
      ...evidence !== void 0 ? { evidence } : {}
    });
    stepNumber += 1;
  };
  if (input.readme?.found === true && input.readme.path !== void 0) {
    push(
      "Read the project README",
      `Start with ${input.readme.path} to understand the project goal and documented setup.`,
      true,
      input.readme.path
    );
  } else {
    push(
      "Inspect top-level files",
      "No root README was detected. Start by reviewing the top-level files and package manifests.",
      false
    );
  }
  const topLanguages = (input.languages?.languages ?? []).slice(0, 3).map((l) => l.language);
  const frameworks = (input.languages?.frameworks ?? []).map((f) => f.name);
  if (topLanguages.length > 0 || (input.dependencies?.manifests.length ?? 0) > 0) {
    const parts = [];
    if (topLanguages.length > 0) parts.push(`languages (${topLanguages.join(", ")})`);
    if (frameworks.length > 0) parts.push(`framework indicators (${frameworks.join(", ")})`);
    if ((input.dependencies?.manifests.length ?? 0) > 0) {
      parts.push(`manifests (${input.dependencies?.manifests.join(", ")})`);
    }
    push(
      "Review the tech stack and dependencies",
      `Familiarize yourself with the detected ${parts.join(", ")}.`,
      true
    );
  }
  const dirs = input.structure?.topLevelDirectories ?? [];
  if (dirs.length > 0) {
    const preview = dirs.slice(0, 5).join(", ");
    push(
      "Explore the repository layout",
      `Inspect the main top-level folders: ${preview}.`,
      true,
      dirs.includes("src") ? "src/" : void 0
    );
  }
  if (input.contribution?.contributingGuide === true) {
    push(
      "Read contribution instructions",
      "Review the repository contributing guide to learn conventions and PR expectations.",
      true,
      "CONTRIBUTING"
    );
  } else if (input.contribution?.docsDirectory === true) {
    push(
      "Check project documentation",
      "No CONTRIBUTING guide was detected. Check the docs/ directory for any developer notes.",
      false,
      "docs/"
    );
  } else {
    push(
      "Check contribution expectations",
      "No CONTRIBUTING guide was detected. Review the README and repository history before opening a PR.",
      false
    );
  }
  if (input.docs?.tests === true) {
    push(
      "Locate existing tests",
      "Browse the detected tests to see how core behavior is exercised and verified.",
      true,
      input.contribution?.testDirectory === true ? "tests/" : void 0
    );
  }
  if (input.docs?.ciWorkflows === true) {
    push(
      "Inspect CI workflows",
      "Review files under .github/workflows/ to see what automated checks run on changes.",
      true,
      ".github/workflows/"
    );
  }
  push(
    "Pick a small area to understand first",
    "Trace one small module or test file end-to-end before proposing changes.",
    true
  );
  return steps;
}
function buildReadiness(input) {
  const dimensions = [];
  {
    const maxScore = 20;
    let score = 0;
    const reasons = [];
    if (input.readme?.found === true && input.readme.readError === void 0) {
      score += 10;
      reasons.push("+10: Root README is present and readable.");
      if (input.readme.title !== void 0 && input.readme.description !== void 0) {
        score += 4;
        reasons.push("+4: README includes a title and description.");
      } else {
        reasons.push("+0: README title or description could not be clearly identified.");
      }
      if (input.readme.installCommands.length > 0 || input.readme.testCommands.length > 0) {
        score += 6;
        reasons.push("+6: README includes install or test command guidance.");
      } else {
        reasons.push("+0: No install or test commands were detected in README.");
      }
    } else if (input.readme?.readError !== void 0) {
      reasons.push("+0: Root README exists but could not be read safely.");
    } else {
      reasons.push("+0: No root README was detected.");
    }
    dimensions.push({
      id: "readme-quality",
      name: "README quality and completeness",
      score,
      maxScore,
      status: statusFor(score, maxScore, input.readme?.readError !== void 0),
      reasons
    });
  }
  {
    const maxScore = 20;
    let score = 0;
    const reasons = [];
    if (input.setup?.ambiguousPackageManagers === true) {
      reasons.push("+0: Ambiguous JavaScript package manager indicators detected.");
    } else if (input.setup?.installCommand !== void 0) {
      score += 8;
      reasons.push(`+8: Clear install command supported by evidence (${input.setup.installCommand}).`);
    } else {
      reasons.push("+0: No unambiguous install command could be derived.");
    }
    if ((input.setup?.runtimes.length ?? 0) > 0) {
      const hasVersion = input.setup?.runtimes.some((r) => r.versionHint !== void 0) ?? false;
      if (hasVersion) {
        score += 6;
        reasons.push("+6: Runtime and version hint detected.");
      } else {
        score += 3;
        reasons.push("+3: Runtime detected, though no explicit version pin was found.");
      }
    } else {
      reasons.push("+0: No runtime requirement indicator detected.");
    }
    if (input.setup?.envExamplePresent === true) {
      score += 6;
      reasons.push("+6: Environment template (.env.example) exists.");
    } else if (input.readme?.envSetupMentioned === true) {
      reasons.push("+0: README mentions environment setup, but no .env.example template exists.");
    } else {
      score += 4;
      reasons.push("+4: No environment template detected or referenced (may not be required).");
    }
    dimensions.push({
      id: "setup-clarity",
      name: "Setup instruction clarity",
      score,
      maxScore,
      status: statusFor(score, maxScore, input.setup?.ambiguousPackageManagers === true),
      reasons
    });
  }
  {
    const maxScore = 20;
    const checks = input.readme?.checks ?? [];
    const warnings = checks.filter((c) => c.status === "warning").length;
    const verified = checks.filter((c) => c.status === "verified").length;
    const unverified = checks.filter((c) => c.status === "unverified").length;
    const reasons = [];
    let score = 0;
    if (checks.length === 0 || verified === 0 && warnings === 0 && unverified === 0) {
      score = 0;
      reasons.push("+0: Insufficient README command/link evidence to verify.");
    } else {
      score = maxScore;
      if (warnings > 0) {
        const deduction = Math.min(maxScore, warnings * 7);
        score -= deduction;
        reasons.push(`-${deduction}: ${warnings} README verification warning(s) found.`);
      }
      if (unverified > 0) {
        const deduction = Math.min(score, unverified * 3);
        score -= deduction;
        reasons.push(`-${deduction}: ${unverified} check(s) lacked enough evidence to verify.`);
      }
      if (verified > 0) {
        reasons.push(`Info: ${verified} README check(s) matched repository evidence.`);
      }
    }
    dimensions.push({
      id: "setup-consistency",
      name: "Setup evidence consistency",
      score,
      maxScore,
      status: statusFor(score, maxScore, warnings > 0),
      reasons
    });
  }
  {
    const maxScore = 15;
    let score = 0;
    const reasons = [];
    if (input.docs?.tests === true) {
      score += 10;
      reasons.push("+10: Test directory or test files detected.");
    } else {
      reasons.push("+0: No test directory or test files detected.");
    }
    if (input.setup?.testCommand !== void 0) {
      score += 5;
      reasons.push(`+5: Test command supported by repository metadata (${input.setup.testCommand}).`);
    } else {
      reasons.push("+0: No test command could be derived from metadata.");
    }
    dimensions.push({
      id: "test-discoverability",
      name: "Test discoverability",
      score,
      maxScore,
      status: statusFor(score, maxScore),
      reasons
    });
  }
  {
    const maxScore = 15;
    let score = 0;
    const reasons = [];
    if (input.contribution?.contributingGuide === true) {
      score += 6;
      reasons.push("+6: CONTRIBUTING guide detected.");
    } else {
      reasons.push("+0: No CONTRIBUTING guide detected.");
    }
    if (input.contribution?.license === true) {
      score += 4;
      reasons.push("+4: LICENSE file detected.");
    } else {
      reasons.push("+0: No LICENSE file detected.");
    }
    if (input.contribution?.codeOfConduct === true) {
      score += 2;
      reasons.push("+2: CODE_OF_CONDUCT detected.");
    }
    if (input.contribution?.issueTemplates === true || input.contribution?.pullRequestTemplate === true) {
      score += 3;
      reasons.push("+3: Issue or pull request template detected.");
    }
    dimensions.push({
      id: "contribution-guidance",
      name: "Contribution guidance",
      score,
      maxScore,
      status: statusFor(score, maxScore),
      reasons
    });
  }
  {
    const maxScore = 10;
    let score = 0;
    const reasons = [];
    if (input.docs?.ciWorkflows === true) {
      score += 5;
      reasons.push("+5: GitHub Actions CI workflow(s) detected.");
    } else {
      reasons.push("+0: No CI workflows detected.");
    }
    if (input.contribution?.docsDirectory === true || input.docs?.security === true) {
      score += 5;
      reasons.push("+5: Additional documentation (docs/ or SECURITY guide) detected.");
    } else {
      reasons.push("+0: No docs/ directory or SECURITY guide detected.");
    }
    dimensions.push({
      id: "dev-documentation",
      name: "Development documentation",
      score,
      maxScore,
      status: statusFor(score, maxScore),
      reasons
    });
  }
  const totalScore = dimensions.reduce((sum, d) => sum + d.score, 0);
  const totalMax = dimensions.reduce((sum, d) => sum + d.maxScore, 0);
  const workspace = input.dependencies?.workspace;
  const workspaceContext = workspace?.isWorkspace === true ? `Workspace root detected (${workspace.discoveredMemberManifestCount} nested member manifest(s) discovered in scanned tree; member glob patterns are not expanded). Score reflects root-level onboarding evidence only and does not evaluate member-level documentation or code quality.` : void 0;
  return {
    score: totalScore,
    maxScore: totalMax,
    rubricVersion: "1.0.0",
    dimensions,
    disclaimer: "Readiness scores summarize static documentation and evidence signals. A high score does not guarantee that setup commands will execute successfully.",
    ...workspaceContext !== void 0 ? { workspaceContext } : {}
  };
}
var onboardingAnalyzer = {
  id: "onboarding",
  name: "Beginner Roadmap and Readiness Analyzer",
  analyze(context) {
    const structure = context.previousMetadata?.["structure"];
    const languages = context.previousMetadata?.["languages"];
    const dependencies = context.previousMetadata?.["dependencies"];
    const docs = context.previousMetadata?.["docs"];
    const readme = context.previousMetadata?.["readme"];
    const setup = context.previousMetadata?.["setup"];
    const contribution = context.previousMetadata?.["contribution"];
    const summary = {
      roadmap: buildRoadmap({
        structure,
        languages,
        dependencies,
        docs,
        readme,
        contribution
      }),
      readiness: buildReadiness({
        dependencies,
        docs,
        readme,
        setup,
        contribution
      })
    };
    return {
      findings: [],
      metadata: { onboarding: summary }
    };
  }
};

// src/analyzers/readme.ts
var README_NAMES2 = /* @__PURE__ */ new Set(["readme", "readme.md", "readme.rst", "readme.txt", "readme.adoc"]);
var MAX_COMMANDS_PER_GROUP = 10;
var MAX_EXTERNAL_LINKS = 10;
var MAX_DESCRIPTION_LENGTH = 240;
var DISCLAIMER = "README verification is static only. Verified checks indicate repository evidence matches the instruction; Pathway never executes commands or proves they succeed at runtime.";
function uniqueCapped(items, limit) {
  return [...new Set(items)].slice(0, limit);
}
function extractTitleAndDescription(text) {
  const lines = text.split(/\r?\n/);
  let title;
  let description;
  let inCodeBlock = false;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith("```") || line.startsWith("~~~")) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock || line.length === 0) {
      continue;
    }
    if (title === void 0 && line.startsWith("# ")) {
      title = line.slice(2).trim().slice(0, 120);
      continue;
    }
    if (description === void 0 && !line.startsWith("#") && !line.startsWith("![") && !line.startsWith("<") && !line.startsWith("---") && !line.startsWith("===")) {
      description = line.slice(0, MAX_DESCRIPTION_LENGTH);
      if (title !== void 0) {
        break;
      }
    }
  }
  return {
    ...title !== void 0 && title.length > 0 ? { title } : {},
    ...description !== void 0 && description.length > 0 ? { description } : {}
  };
}
function extractHeadings(text) {
  const headings = [];
  let inCodeBlock = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith("```") || line.startsWith("~~~")) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) {
      continue;
    }
    const match = /^#{1,4}\s+(.+)$/.exec(line);
    if (match?.[1] !== void 0) {
      headings.push(match[1].trim().slice(0, 80));
    }
  }
  return uniqueCapped(headings, 25);
}
function extractCommands(text) {
  const install = [];
  const dev = [];
  const build = [];
  const test = [];
  const installPattern = /\b(?:npm\s+(?:install|ci)|pnpm\s+install|yarn(?:\s+install)?|bun\s+install|pip3?\s+install\s+-r\s+\S+|poetry\s+install|cargo\s+build|go\s+mod\s+download)\b/gi;
  const devPattern = /\b(?:npm\s+(?:run\s+(?:dev|start)|start)|pnpm\s+(?:run\s+)?dev|yarn\s+(?:run\s+)?dev|bun\s+run\s+dev)\b/gi;
  const buildPattern = /\b(?:npm\s+run\s+build|pnpm\s+(?:run\s+)?build|yarn\s+(?:run\s+)?build|bun\s+run\s+build|cargo\s+build|go\s+build)\b/gi;
  const testPattern = /\b(?:npm\s+(?:test|run\s+test)|pnpm\s+(?:run\s+)?test|yarn\s+(?:run\s+)?test|bun\s+(?:run\s+)?test|pytest|cargo\s+test|go\s+test)\b/gi;
  const collect = (pattern, target) => {
    for (const match of text.matchAll(pattern)) {
      const normalized = match[0].trim().replace(/\s+/g, " ");
      if (normalized.length > 0) {
        target.push(normalized);
      }
    }
  };
  collect(installPattern, install);
  collect(devPattern, dev);
  collect(buildPattern, build);
  collect(testPattern, test);
  return {
    install: uniqueCapped(install, MAX_COMMANDS_PER_GROUP),
    dev: uniqueCapped(dev, MAX_COMMANDS_PER_GROUP),
    build: uniqueCapped(build, MAX_COMMANDS_PER_GROUP),
    test: uniqueCapped(test, MAX_COMMANDS_PER_GROUP)
  };
}
function extractPrerequisites(text) {
  const results = [];
  const patterns = [
    /\bNode(?:\.js)?\s*(?:>=|>|v)?\s*\d+(?:\.\d+)*(?:\+)?/gi,
    /\bPython\s*(?:>=|>|v)?\s*\d+(?:\.\d+)*(?:\+)?/gi,
    /\bRust\s*(?:>=|>|v)?\s*\d+(?:\.\d+)*(?:\+)?/gi,
    /\bGo\s*(?:>=|>|v)?\s*\d+\.\d+(?:\+)?/gi
  ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      results.push(match[0].trim().replace(/\s+/g, " "));
    }
  }
  return uniqueCapped(results, 8);
}
function extractLinks(text) {
  const contributionLinks = [];
  const localDocLinks = [];
  const externalLinks = [];
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const rawTarget = match[1]?.trim() ?? "";
    if (rawTarget.length === 0 || rawTarget.startsWith("#")) {
      continue;
    }
    if (/^https?:\/\//i.test(rawTarget)) {
      externalLinks.push(rawTarget.slice(0, 200));
      continue;
    }
    const cleanTarget = rawTarget.split("#")[0]?.replace(/^\.\//, "") ?? "";
    if (cleanTarget.length === 0) {
      continue;
    }
    if (/contributing/i.test(cleanTarget)) {
      contributionLinks.push(cleanTarget);
    }
    if (/\.md$/i.test(cleanTarget)) {
      localDocLinks.push(cleanTarget);
    }
  }
  return {
    contributionLinks: uniqueCapped(contributionLinks, 5),
    localDocLinks: uniqueCapped(localDocLinks, 10),
    externalLinks: uniqueCapped(externalLinks, MAX_EXTERNAL_LINKS)
  };
}
function extractPackageJsonScripts(raw) {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {};
  }
  const scripts = raw["scripts"];
  if (typeof scripts !== "object" || scripts === null || Array.isArray(scripts)) {
    return {};
  }
  const result = {};
  for (const [key, value] of Object.entries(scripts)) {
    if (typeof value === "string") {
      result[key] = value;
    }
  }
  return result;
}
var readmeAnalyzer = {
  id: "readme",
  name: "README Intelligence and Verification Analyzer",
  async analyze(context) {
    const rootReadme = context.entries.find(
      (e) => e.type === "file" && e.depth === 1 && README_NAMES2.has(e.name.toLowerCase())
    );
    const findings = [];
    if (rootReadme === void 0) {
      const summary2 = {
        found: false,
        sections: [],
        installCommands: [],
        devCommands: [],
        buildCommands: [],
        testCommands: [],
        prerequisites: [],
        envSetupMentioned: false,
        contributionLinks: [],
        externalLinks: [],
        checks: [
          {
            id: "readme-present",
            subject: "README",
            status: "missing",
            message: "No root README file was found to analyze."
          }
        ],
        disclaimer: DISCLAIMER
      };
      return { findings, metadata: { readme: summary2 } };
    }
    let text;
    try {
      text = await readContextText(context, rootReadme.relativePath);
    } catch (error) {
      const safeMessage = error instanceof PathwayError ? error.message : `Unable to read ${rootReadme.relativePath}.`;
      findings.push({
        id: "readme-read-error",
        severity: "warning",
        category: "readme",
        title: "Could not read README file",
        message: safeMessage,
        relativePath: rootReadme.relativePath
      });
      const summary2 = {
        found: true,
        path: rootReadme.relativePath,
        sections: [],
        installCommands: [],
        devCommands: [],
        buildCommands: [],
        testCommands: [],
        prerequisites: [],
        envSetupMentioned: false,
        contributionLinks: [],
        externalLinks: [],
        checks: [
          {
            id: "readme-readable",
            subject: rootReadme.relativePath,
            status: "warning",
            message: safeMessage
          }
        ],
        readError: safeMessage,
        disclaimer: DISCLAIMER
      };
      return { findings, metadata: { readme: summary2 } };
    }
    const { title, description } = extractTitleAndDescription(text);
    const sections = extractHeadings(text);
    const commands = extractCommands(text);
    const prerequisites = extractPrerequisites(text);
    const { contributionLinks, localDocLinks, externalLinks } = extractLinks(text);
    const envSetupMentioned = /\.env\.example|\.env\.sample|\.env\.template|environment variables?/i.test(
      text
    );
    const filesLower = new Map(
      context.entries.filter((e) => e.type === "file").map((e) => [e.relativePath.toLowerCase(), e.relativePath])
    );
    let packageScripts;
    const rootPkg = filesLower.get("package.json");
    if (rootPkg !== void 0) {
      try {
        const rawPkg = await readContextJson(context, rootPkg);
        packageScripts = extractPackageJsonScripts(rawPkg);
      } catch {
        packageScripts = void 0;
      }
    }
    const checks = [];
    const verifyScriptCommand = (command, scriptName) => {
      if (packageScripts === void 0) {
        checks.push({
          id: `readme-script-${scriptName}`,
          subject: command,
          status: "unverified",
          message: `Cannot verify "${command}" because no readable root package.json was found.`
        });
        return;
      }
      if (Object.prototype.hasOwnProperty.call(packageScripts, scriptName)) {
        checks.push({
          id: `readme-script-${scriptName}`,
          subject: command,
          status: "verified",
          message: `Root package.json defines a "${scriptName}" script.`,
          evidence: "package.json scripts"
        });
      } else {
        checks.push({
          id: `readme-script-${scriptName}`,
          subject: command,
          status: "warning",
          message: `README references "${command}", but root package.json has no "${scriptName}" script.`,
          evidence: "package.json scripts"
        });
        findings.push({
          id: `readme-missing-script-${scriptName}`,
          severity: "warning",
          category: "readme",
          title: `README command references missing script "${scriptName}"`,
          message: `The README mentions "${command}", but "${scriptName}" was not found in root package.json scripts.`,
          relativePath: rootReadme.relativePath,
          recommendation: `Update the README command or add a "${scriptName}" script to package.json.`
        });
      }
    };
    const allMentionedCommands = [
      ...commands.dev,
      ...commands.build,
      ...commands.test
    ];
    const checkedScripts = /* @__PURE__ */ new Set();
    for (const cmd of allMentionedCommands) {
      const runMatch = /\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(dev|start|build|test)\b/i.exec(cmd);
      const scriptName = runMatch?.[1]?.toLowerCase();
      if (scriptName !== void 0 && !checkedScripts.has(scriptName)) {
        checkedScripts.add(scriptName);
        verifyScriptCommand(cmd, scriptName);
      }
    }
    for (const cmd of commands.install) {
      const reqMatch = /pip3?\s+install\s+-r\s+(\S+)/i.exec(cmd);
      if (reqMatch?.[1] !== void 0) {
        const refFile = reqMatch[1].replace(/^\.\//, "");
        if (filesLower.has(refFile.toLowerCase())) {
          checks.push({
            id: "readme-pip-requirements",
            subject: cmd,
            status: "verified",
            message: `Referenced file "${refFile}" exists in the repository.`,
            evidence: refFile
          });
        } else {
          checks.push({
            id: "readme-pip-requirements",
            subject: cmd,
            status: "warning",
            message: `README references "${refFile}", which was not found in the scanned repository.`
          });
          findings.push({
            id: "readme-missing-requirements-file",
            severity: "warning",
            category: "readme",
            title: `README references missing file "${refFile}"`,
            message: `Command "${cmd}" references "${refFile}", which was not detected.`,
            relativePath: rootReadme.relativePath
          });
        }
      } else if (/poetry\s+install/i.test(cmd)) {
        const exists = filesLower.has("pyproject.toml");
        checks.push({
          id: "readme-poetry-install",
          subject: cmd,
          status: exists ? "verified" : "warning",
          message: exists ? "pyproject.toml exists to support Poetry installation." : 'README mentions "poetry install", but pyproject.toml was not found.',
          ...exists ? { evidence: "pyproject.toml" } : {}
        });
      } else if (/\b(?:npm|pnpm|yarn|bun)\s+(?:install|ci)\b/i.test(cmd)) {
        const exists = rootPkg !== void 0;
        checks.push({
          id: "readme-js-install",
          subject: cmd,
          status: exists ? "verified" : "warning",
          message: exists ? "Root package.json exists to support JavaScript dependency installation." : `README mentions "${cmd}", but root package.json was not found.`,
          ...exists ? { evidence: "package.json" } : {}
        });
      }
    }
    if (envSetupMentioned) {
      const envExampleEntry = context.entries.find(
        (e) => e.type === "file" && e.depth === 1 && ALLOWED_ENV_TEMPLATE_NAMES.has(e.name.toLowerCase())
      );
      if (envExampleEntry !== void 0) {
        checks.push({
          id: "readme-env-example",
          subject: ".env.example",
          status: "verified",
          message: `Environment template "${envExampleEntry.relativePath}" exists (contents not read).`,
          evidence: envExampleEntry.relativePath
        });
      } else {
        checks.push({
          id: "readme-env-example",
          subject: ".env.example",
          status: "warning",
          message: "README mentions environment setup/.env.example, but no template file was found at root."
        });
        findings.push({
          id: "readme-missing-env-example",
          severity: "warning",
          category: "readme",
          title: "Environment template referenced in README was not found",
          message: "The README mentions environment configuration, but no .env.example template file exists at root.",
          relativePath: rootReadme.relativePath
        });
      }
    }
    for (const docLink of localDocLinks) {
      const exists = filesLower.has(docLink.toLowerCase());
      checks.push({
        id: `readme-link-${docLink.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        subject: docLink,
        status: exists ? "verified" : "warning",
        message: exists ? `Referenced documentation file "${docLink}" exists.` : `README links to "${docLink}", which was not found in the repository.`,
        ...exists ? { evidence: docLink } : {}
      });
      if (!exists) {
        findings.push({
          id: `readme-broken-doc-link-${docLink.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
          severity: "warning",
          category: "readme",
          title: `README links to missing file "${docLink}"`,
          message: `A local documentation link points to "${docLink}", which was not found.`,
          relativePath: rootReadme.relativePath
        });
      }
    }
    const summary = {
      found: true,
      path: rootReadme.relativePath,
      ...title !== void 0 ? { title } : {},
      ...description !== void 0 ? { description } : {},
      sections,
      installCommands: commands.install,
      devCommands: commands.dev,
      buildCommands: commands.build,
      testCommands: commands.test,
      prerequisites,
      envSetupMentioned,
      contributionLinks,
      externalLinks,
      checks,
      disclaimer: DISCLAIMER
    };
    return {
      findings,
      metadata: { readme: summary }
    };
  }
};

// src/analyzers/setup.ts
function sanitizeVersionHint(raw) {
  const firstLine = raw.split(/\r?\n/)[0]?.trim() ?? "";
  if (firstLine.length === 0 || firstLine.length > 32) {
    return void 0;
  }
  if (!/^[vV0-9^~><=.*\s-]+$/.test(firstLine)) {
    return void 0;
  }
  return firstLine;
}
function readPackageJsonInfo(raw) {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { scripts: {} };
  }
  const record = raw;
  const scripts = {};
  const rawScripts = record["scripts"];
  if (typeof rawScripts === "object" && rawScripts !== null && !Array.isArray(rawScripts)) {
    for (const [k, v] of Object.entries(rawScripts)) {
      if (typeof v === "string") {
        scripts[k] = v;
      }
    }
  }
  const engines = record["engines"];
  let nodeEngine;
  if (typeof engines === "object" && engines !== null && !Array.isArray(engines)) {
    const rawNode = engines["node"];
    if (typeof rawNode === "string") {
      nodeEngine = sanitizeVersionHint(rawNode);
    }
  }
  return {
    scripts,
    ...nodeEngine !== void 0 ? { nodeEngine } : {}
  };
}
function pickJsRunner(managers) {
  if (managers.includes("pnpm")) return "pnpm";
  if (managers.includes("Yarn")) return "yarn";
  if (managers.includes("Bun")) return "bun";
  return "npm";
}
var setupAnalyzer = {
  id: "setup",
  name: "Setup Intelligence Analyzer",
  async analyze(context) {
    const deps = context.previousMetadata?.["dependencies"];
    const docs = context.previousMetadata?.["docs"];
    const rootFiles = new Map(
      context.entries.filter((e) => e.type === "file" && e.depth === 1).map((e) => [e.name.toLowerCase(), e.relativePath])
    );
    const runtimes = [];
    const evidenceNotes = [];
    const findings = [];
    let scripts = {};
    let nodeEngine;
    const pkgPath = rootFiles.get("package.json");
    if (pkgPath !== void 0) {
      try {
        const rawPkg = await readContextJson(context, pkgPath);
        const info = readPackageJsonInfo(rawPkg);
        scripts = info.scripts;
        nodeEngine = info.nodeEngine;
      } catch {
      }
    }
    const nvmrcPath = rootFiles.get(".nvmrc") ?? rootFiles.get(".node-version");
    let nvmVersion;
    if (nvmrcPath !== void 0) {
      try {
        const text = await readContextText(context, nvmrcPath);
        nvmVersion = sanitizeVersionHint(text);
      } catch {
        nvmVersion = void 0;
      }
    }
    if (pkgPath !== void 0 || nvmrcPath !== void 0) {
      const hint = nvmVersion ?? nodeEngine;
      const source = nvmVersion !== void 0 && nvmrcPath !== void 0 ? nvmrcPath : nodeEngine !== void 0 ? "package.json engines.node" : "package.json";
      runtimes.push({
        name: "Node.js",
        ...hint !== void 0 ? { versionHint: hint } : {},
        source
      });
    }
    const pythonVersionPath = rootFiles.get(".python-version");
    let pythonVersion;
    if (pythonVersionPath !== void 0) {
      try {
        const text = await readContextText(context, pythonVersionPath);
        pythonVersion = sanitizeVersionHint(text);
      } catch {
        pythonVersion = void 0;
      }
    }
    if (rootFiles.has("pyproject.toml") || rootFiles.has("requirements.txt") || pythonVersionPath !== void 0) {
      runtimes.push({
        name: "Python",
        ...pythonVersion !== void 0 ? { versionHint: pythonVersion } : {},
        source: pythonVersionPath ?? (rootFiles.has("pyproject.toml") ? "pyproject.toml" : "requirements.txt")
      });
    }
    if (rootFiles.has("cargo.toml")) {
      runtimes.push({ name: "Rust", source: "Cargo.toml" });
    }
    if (rootFiles.has("go.mod")) {
      runtimes.push({ name: "Go", source: "go.mod" });
    }
    const packageManagers = deps?.packageManagers ?? [];
    const ambiguous = deps?.ambiguousJsPackageManagers ?? false;
    const availableScripts = Object.keys(scripts).sort((a, b) => a.localeCompare(b));
    let installCommand;
    let devCommand;
    let buildCommand;
    let testCommand;
    if (ambiguous) {
      evidenceNotes.push(
        "Multiple JavaScript package manager indicators detected; install/run commands omitted to avoid guessing."
      );
      findings.push({
        id: "setup-ambiguous-package-manager",
        severity: "warning",
        category: "setup",
        title: "Ambiguous JavaScript package manager",
        message: "Conflicting lockfiles prevent determining a single canonical install command.",
        recommendation: "Confirm which package manager is canonical in project documentation."
      });
    } else if (pkgPath !== void 0) {
      const runner = pickJsRunner(packageManagers);
      installCommand = runner === "yarn" ? "yarn install" : `${runner} install`;
      evidenceNotes.push(`Install command derived from ${pkgPath} and detected package manager (${runner}).`);
      if (Object.prototype.hasOwnProperty.call(scripts, "dev")) {
        devCommand = runner === "yarn" ? "yarn dev" : `${runner} run dev`;
        evidenceNotes.push("Development command supported by package.json scripts.dev.");
      } else if (Object.prototype.hasOwnProperty.call(scripts, "start")) {
        devCommand = runner === "yarn" ? "yarn start" : `${runner} start`;
        evidenceNotes.push("Start command supported by package.json scripts.start.");
      }
      if (Object.prototype.hasOwnProperty.call(scripts, "build")) {
        buildCommand = runner === "yarn" ? "yarn build" : `${runner} run build`;
        evidenceNotes.push("Build command supported by package.json scripts.build.");
      }
      if (Object.prototype.hasOwnProperty.call(scripts, "test")) {
        testCommand = runner === "yarn" ? "yarn test" : `${runner} test`;
        evidenceNotes.push("Test command supported by package.json scripts.test.");
      }
    } else if (packageManagers.includes("Poetry")) {
      installCommand = "poetry install";
      evidenceNotes.push("Install command derived from Poetry project indicator.");
    } else if (rootFiles.has("requirements.txt")) {
      installCommand = "pip install -r requirements.txt";
      evidenceNotes.push("Install command derived from requirements.txt.");
    } else if (rootFiles.has("cargo.toml")) {
      buildCommand = "cargo build";
      testCommand = "cargo test";
      evidenceNotes.push("Build and test commands derived from Cargo.toml.");
    } else if (rootFiles.has("go.mod")) {
      installCommand = "go mod download";
      buildCommand = "go build ./...";
      testCommand = "go test ./...";
      evidenceNotes.push("Go module commands derived from go.mod.");
    }
    const summary = {
      runtimes,
      packageManagers,
      ambiguousPackageManagers: ambiguous,
      ...installCommand !== void 0 ? { installCommand } : {},
      ...devCommand !== void 0 ? { devCommand } : {},
      ...buildCommand !== void 0 ? { buildCommand } : {},
      ...testCommand !== void 0 ? { testCommand } : {},
      availableScripts,
      envExamplePresent: docs?.envExample ?? false,
      ciPresent: docs?.ciWorkflows ?? false,
      evidenceNotes
    };
    return {
      findings,
      metadata: { setup: summary }
    };
  }
};

// src/analyzers/structure.ts
function detectOrganizationPatterns(entries) {
  const patterns = [];
  const topLevelDirNames = new Set(
    entries.filter((e) => e.depth === 1 && e.type === "directory").map((e) => e.name.toLowerCase())
  );
  const pathsLower = new Set(entries.map((e) => e.relativePath.toLowerCase()));
  if (topLevelDirNames.has("src")) {
    patterns.push("src-layout");
  }
  if (topLevelDirNames.has("lib")) {
    patterns.push("lib-layout");
  }
  if (topLevelDirNames.has("app") || pathsLower.has("src/app")) {
    patterns.push("app-directory");
  }
  if (topLevelDirNames.has("pages") || pathsLower.has("src/pages")) {
    patterns.push("pages-directory");
  }
  if (topLevelDirNames.has("packages")) {
    patterns.push("monorepo-packages");
  }
  if (topLevelDirNames.has("apps")) {
    patterns.push("monorepo-apps");
  }
  if (topLevelDirNames.has("tests") || topLevelDirNames.has("test") || topLevelDirNames.has("__tests__") || topLevelDirNames.has("spec")) {
    patterns.push("tests-directory");
  }
  if (topLevelDirNames.has("docs") || topLevelDirNames.has("doc")) {
    patterns.push("docs-directory");
  }
  if (entries.some(
    (e) => e.type === "file" && e.relativePath.toLowerCase().startsWith(".github/workflows/") && (e.name.toLowerCase().endsWith(".yml") || e.name.toLowerCase().endsWith(".yaml"))
  )) {
    patterns.push("github-actions-ci");
  }
  return patterns.sort();
}
var structureAnalyzer = {
  id: "structure",
  name: "Project Structure Analyzer",
  analyze(context) {
    const topLevelDirectories = [];
    const topLevelFiles = [];
    let totalFiles = 0;
    let totalDirectories = 0;
    let maxDepthReached = 0;
    for (const entry of context.entries) {
      if (entry.depth > maxDepthReached) {
        maxDepthReached = entry.depth;
      }
      if (entry.type === "directory") {
        totalDirectories += 1;
        if (entry.depth === 1) {
          topLevelDirectories.push(entry.name);
        }
      } else {
        totalFiles += 1;
        if (entry.depth === 1) {
          topLevelFiles.push(entry.name);
        }
      }
    }
    topLevelDirectories.sort((a, b) => a.localeCompare(b));
    topLevelFiles.sort((a, b) => a.localeCompare(b));
    const patterns = detectOrganizationPatterns(context.entries);
    const summary = {
      topLevelDirectories,
      topLevelFiles,
      totalFiles,
      totalDirectories,
      maxDepthReached,
      patterns
    };
    const findings = [];
    if (totalFiles === 0 && totalDirectories === 0) {
      findings.push({
        id: "structure-empty",
        severity: "info",
        category: "structure",
        title: "Repository appears empty",
        message: "No scannable files or directories were discovered inside the repository root."
      });
    } else if (patterns.length > 0) {
      findings.push({
        id: "structure-patterns",
        severity: "info",
        category: "structure",
        title: "Project organization patterns detected",
        message: `Detected layout patterns: ${patterns.join(", ")}.`
      });
    }
    return {
      findings,
      metadata: { structure: summary }
    };
  }
};

// src/analyzers/index.ts
var defaultAnalyzers = [
  structureAnalyzer,
  languagesAnalyzer,
  dependenciesAnalyzer,
  docsAnalyzer,
  readmeAnalyzer,
  setupAnalyzer,
  contributionAnalyzer,
  onboardingAnalyzer
];
async function runAnalyzers(context, analyzers = defaultAnalyzers) {
  const findings = [];
  const metadata = {};
  const warnings = [];
  for (const analyzer of analyzers) {
    try {
      const result = await analyzer.analyze({
        ...context,
        previousMetadata: metadata
      });
      findings.push(...result.findings);
      if (result.metadata !== void 0) {
        Object.assign(metadata, result.metadata);
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      warnings.push({
        code: "analyzer_failed",
        relativePath: ".",
        message: `Analyzer "${analyzer.id}" failed: ${reason}`
      });
    }
  }
  return { findings, metadata, warnings };
}

// src/fs/walker.ts
import fs4 from "node:fs/promises";
import path5 from "node:path";
import { performance } from "node:perf_hooks";
function getErrorCode3(error) {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = error.code;
    return typeof code === "string" ? code : void 0;
  }
  return void 0;
}
function isPermissionError(error) {
  const code = getErrorCode3(error);
  return code === "EACCES" || code === "EPERM";
}
async function walkRepository(inputRootPath, options = {}) {
  const rootPath = await validateRepositoryRoot(inputRootPath);
  const limits = resolveScanLimits(options);
  const ignoredDirectories = buildIgnoredDirectoriesSet(options.ignoredDirectories);
  const startTime = performance.now();
  const entries = [];
  const warnings = [];
  const stack = [{ dirPath: rootPath, depth: 0 }];
  let filesScanned = 0;
  let directoriesScanned = 0;
  let symlinksSkipped = 0;
  let ignoredDirectoriesSkipped = 0;
  let sensitiveFilesSkipped = 0;
  let maxDepthReached = 0;
  let truncated = false;
  let truncationReason;
  while (stack.length > 0) {
    const elapsedMs = performance.now() - startTime;
    if (elapsedMs >= limits.maxDurationMs) {
      truncated = true;
      truncationReason = "max_duration";
      warnings.push({
        code: "limit_max_duration",
        relativePath: ".",
        message: `Scan stopped after reaching maximum duration of ${limits.maxDurationMs} ms.`
      });
      break;
    }
    const frame = stack.pop();
    if (!frame) {
      break;
    }
    const { dirPath, depth } = frame;
    if (!isPathInsideRoot(rootPath, dirPath, { allowRoot: true })) {
      warnings.push({
        code: "path_outside_root",
        relativePath: toPosixRelativePath(rootPath, dirPath),
        message: "Skipped directory outside the repository root."
      });
      continue;
    }
    let dirents;
    try {
      dirents = await fs4.readdir(dirPath, { withFileTypes: true });
    } catch (error) {
      const rel = depth === 0 ? "." : toPosixRelativePath(rootPath, dirPath);
      if (isPermissionError(error)) {
        warnings.push({
          code: "permission_denied",
          relativePath: rel,
          message: `Permission denied reading directory: ${rel}`
        });
      } else {
        warnings.push({
          code: "entry_unreadable",
          relativePath: rel,
          message: `Could not read directory: ${rel}`
        });
      }
      continue;
    }
    dirents.sort((a, b) => a.name.localeCompare(b.name));
    for (const dirent of dirents) {
      if (performance.now() - startTime >= limits.maxDurationMs) {
        truncated = true;
        truncationReason = "max_duration";
        warnings.push({
          code: "limit_max_duration",
          relativePath: ".",
          message: `Scan stopped after reaching maximum duration of ${limits.maxDurationMs} ms.`
        });
        break;
      }
      const entryPath = path5.join(dirPath, dirent.name);
      const relativePath = toPosixRelativePath(rootPath, entryPath);
      const entryDepth = depth + 1;
      if (!isPathInsideRoot(rootPath, entryPath)) {
        warnings.push({
          code: "path_outside_root",
          relativePath,
          message: "Skipped entry outside the repository root."
        });
        continue;
      }
      if (isSymbolicLinkEntry(dirent)) {
        symlinksSkipped += 1;
        warnings.push({
          code: "symlink_skipped",
          relativePath,
          message: "Skipped symbolic link."
        });
        continue;
      }
      if (dirent.isDirectory()) {
        if (isIgnoredDirectory(dirent.name, ignoredDirectories)) {
          ignoredDirectoriesSkipped += 1;
          continue;
        }
        directoriesScanned += 1;
        if (entryDepth > maxDepthReached) {
          maxDepthReached = entryDepth;
        }
        entries.push({
          relativePath,
          name: dirent.name,
          depth: entryDepth,
          type: "directory",
          isAllowedMetadata: false,
          isSensitive: false
        });
        if (entryDepth >= limits.maxDepth) {
          warnings.push({
            code: "limit_max_depth",
            relativePath,
            message: `Skipped descending into directory beyond maxDepth (${limits.maxDepth}).`
          });
          continue;
        }
        stack.push({ dirPath: entryPath, depth: entryDepth });
        continue;
      }
      if (dirent.isFile()) {
        if (filesScanned >= limits.maxFiles) {
          truncated = true;
          truncationReason = "max_files";
          warnings.push({
            code: "limit_max_files",
            relativePath,
            message: `Scan stopped after reaching maximum file count of ${limits.maxFiles}.`
          });
          break;
        }
        let stats;
        try {
          stats = await fs4.lstat(entryPath);
        } catch (error) {
          if (isPermissionError(error)) {
            warnings.push({
              code: "permission_denied",
              relativePath,
              message: `Permission denied inspecting file: ${relativePath}`
            });
          } else {
            warnings.push({
              code: "entry_unreadable",
              relativePath,
              message: `Could not inspect file: ${relativePath}`
            });
          }
          continue;
        }
        if (isSymbolicLinkEntry(stats)) {
          symlinksSkipped += 1;
          warnings.push({
            code: "symlink_skipped",
            relativePath,
            message: "Skipped symbolic link."
          });
          continue;
        }
        if (!stats.isFile()) {
          continue;
        }
        if (isSensitiveFile(dirent.name)) {
          sensitiveFilesSkipped += 1;
          warnings.push({
            code: "sensitive_file_skipped",
            relativePath,
            message: "Skipped sensitive file."
          });
          continue;
        }
        filesScanned += 1;
        if (entryDepth > maxDepthReached) {
          maxDepthReached = entryDepth;
        }
        entries.push({
          relativePath,
          name: dirent.name,
          depth: entryDepth,
          type: "file",
          sizeBytes: stats.size,
          isAllowedMetadata: isAllowedMetadataFile(dirent.name),
          isSensitive: false
        });
      }
    }
    if (truncated) {
      break;
    }
  }
  const durationMs = Math.max(0, Math.round(performance.now() - startTime));
  return {
    rootPath,
    entries,
    warnings,
    stats: {
      filesScanned,
      directoriesScanned,
      symlinksSkipped,
      ignoredDirectoriesSkipped,
      sensitiveFilesSkipped,
      warningsCount: warnings.length,
      maxDepthReached,
      durationMs
    },
    truncated,
    ...truncationReason !== void 0 ? { truncationReason } : {}
  };
}

// src/core/scanner.ts
async function scanRepository(inputPath, options = {}) {
  const limits = resolveScanLimits(options);
  const walkResult = await walkRepository(inputPath, options);
  const analyzerResult = await runAnalyzers(
    {
      rootPath: walkResult.rootPath,
      entries: walkResult.entries,
      warnings: walkResult.warnings,
      limits
    },
    options.analyzers ?? defaultAnalyzers
  );
  const allWarnings = [...walkResult.warnings, ...analyzerResult.warnings];
  const scannedAt = (/* @__PURE__ */ new Date()).toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    rootPath: walkResult.rootPath,
    scannedAt,
    entries: walkResult.entries,
    findings: analyzerResult.findings,
    warnings: allWarnings,
    stats: {
      ...walkResult.stats,
      warningsCount: allWarnings.length
    },
    truncated: walkResult.truncated,
    ...walkResult.truncationReason !== void 0 ? { truncationReason: walkResult.truncationReason } : {},
    source: {
      type: "local",
      scanTimestamp: scannedAt,
      complete: !walkResult.truncated,
      limitations: walkResult.truncated ? [
        {
          code: walkResult.truncationReason ?? "truncated",
          message: `Local scan stopped early due to ${walkResult.truncationReason ?? "scan limit"}.`
        }
      ] : []
    },
    metadata: analyzerResult.metadata
  };
}

// src/action/inputs.ts
import path6 from "node:path";
var VALID_FAIL_ON_POLICIES = /* @__PURE__ */ new Set([
  "never",
  "warning",
  "error",
  "readiness-score"
]);
function readInput(env, name) {
  const key = `INPUT_${name.toUpperCase()}`;
  const value = env[key];
  if (value === void 0) {
    return void 0;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : void 0;
}
function parseFailOn(raw) {
  if (raw === void 0) {
    return "never";
  }
  const normalized = raw.toLowerCase();
  if (!VALID_FAIL_ON_POLICIES.has(normalized)) {
    throw new PathwayError(
      "INVALID_REPOSITORY_PATH",
      `Invalid "fail-on" input "${raw}". Allowed values: never, warning, error, readiness-score.`
    );
  }
  return normalized;
}
function parseMinReadinessScore(raw) {
  if (raw === void 0) {
    return 60;
  }
  if (!/^\d+$/.test(raw)) {
    throw new PathwayError(
      "INVALID_REPOSITORY_PATH",
      `Invalid "min-readiness-score" input "${raw}". Expected an integer from 0 to 100.`
    );
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 100) {
    throw new PathwayError(
      "INVALID_REPOSITORY_PATH",
      `Invalid "min-readiness-score" input "${raw}". Expected an integer from 0 to 100.`
    );
  }
  return parsed;
}
function parseBooleanInput(raw, name, defaultValue) {
  if (raw === void 0) {
    return defaultValue;
  }
  const normalized = raw.toLowerCase();
  if (normalized === "true") {
    return true;
  }
  if (normalized === "false") {
    return false;
  }
  throw new PathwayError(
    "INVALID_REPOSITORY_PATH",
    `Invalid "${name}" input "${raw}". Expected "true" or "false".`
  );
}
function parseActionInputs(env = process.env) {
  const scanPath = readInput(env, "scan-path") ?? ".";
  if (scanPath.includes("\0")) {
    throw new PathwayError(
      "INVALID_REPOSITORY_PATH",
      'Invalid "scan-path" input: null bytes are not allowed.'
    );
  }
  return {
    scanPath,
    failOn: parseFailOn(readInput(env, "fail-on")),
    minReadinessScore: parseMinReadinessScore(readInput(env, "min-readiness-score")),
    writeSummary: parseBooleanInput(readInput(env, "write-summary"), "write-summary", true)
  };
}
async function resolveWorkspaceScanPath(env, scanPath) {
  const rawWorkspace = env["GITHUB_WORKSPACE"]?.trim();
  if (rawWorkspace === void 0 || rawWorkspace.length === 0) {
    throw new PathwayError(
      "INVALID_REPOSITORY_PATH",
      "GITHUB_WORKSPACE is not set. Run this action inside a GitHub Actions workspace or provide GITHUB_WORKSPACE."
    );
  }
  const canonicalWorkspace = await validateRepositoryRoot(rawWorkspace);
  if (scanPath.includes("\0")) {
    throw new PathwayError(
      "INVALID_REPOSITORY_PATH",
      'Invalid "scan-path" input: null bytes are not allowed.'
    );
  }
  const candidatePath = path6.isAbsolute(scanPath) ? path6.resolve(scanPath) : path6.resolve(canonicalWorkspace, scanPath);
  if (!isPathInsideRoot(canonicalWorkspace, candidatePath, { allowRoot: true })) {
    throw new PathwayError(
      "PATH_OUTSIDE_ROOT",
      `Configured scan-path "${scanPath}" resolves outside GITHUB_WORKSPACE.`,
      { targetPath: candidatePath }
    );
  }
  const canonicalTarget = await validateRepositoryRoot(candidatePath);
  if (!isPathInsideRoot(canonicalWorkspace, canonicalTarget, { allowRoot: true })) {
    throw new PathwayError(
      "PATH_OUTSIDE_ROOT",
      `Resolved scan-path "${scanPath}" escapes GITHUB_WORKSPACE.`,
      { targetPath: canonicalTarget }
    );
  }
  return canonicalTarget;
}

// src/action/policy.ts
function getReadinessScore(report) {
  const onboarding = report.metadata["onboarding"];
  const score = onboarding?.readiness.score;
  if (typeof score !== "number" || !Number.isFinite(score)) {
    throw new Error("Scan report is missing a valid onboarding readiness score.");
  }
  return score;
}
function evaluateFailurePolicy(report, inputs) {
  if (inputs.failOn === "never") {
    return { shouldFail: false };
  }
  if (inputs.failOn === "warning") {
    const warningCount = report.findings.filter((f) => f.severity === "warning").length;
    if (warningCount > 0) {
      return {
        shouldFail: true,
        reason: `Policy "warning" triggered: found ${warningCount} warning finding(s).`
      };
    }
    return { shouldFail: false };
  }
  if (inputs.failOn === "error") {
    const errorCount = report.findings.filter((f) => f.severity === "error").length;
    if (errorCount > 0) {
      return {
        shouldFail: true,
        reason: `Policy "error" triggered: found ${errorCount} error finding(s).`
      };
    }
    return { shouldFail: false };
  }
  const score = getReadinessScore(report);
  if (score < inputs.minReadinessScore) {
    return {
      shouldFail: true,
      reason: `Policy "readiness-score" triggered: score ${score}/100 is below minimum threshold ${inputs.minReadinessScore}.`
    };
  }
  return { shouldFail: false };
}

// src/action/summary.ts
import path7 from "node:path";
function escapeMarkdown(value) {
  const normalized = value.replace(/[\r\n\t]+/g, " ").replace(/[\u0000-\u001F\u007F]/g, "").trim();
  return normalized.replace(/\\/g, "\\\\").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\|/g, "\\|").replace(/\[/g, "\\[").replace(/\]/g, "\\]").replace(/\*/g, "\\*").replace(/_/g, "\\_").replace(/~/g, "\\~").replace(/#/g, "\\#").replace(/`/g, "&#96;").replace(/::/g, ":&#8203;:");
}
function safeList(values, fallback = "None detected") {
  if (values.length === 0) {
    return fallback;
  }
  return values.map((v) => escapeMarkdown(v)).join(", ");
}
function boolText(value, yes = "Present", no = "Missing") {
  return value ? yes : no;
}
function formatStepSummary(report, version) {
  const lines = [];
  const repoName = escapeMarkdown(path7.basename(report.rootPath) || "repository");
  const safeVersion = escapeMarkdown(version);
  const structure = report.metadata["structure"];
  const languages = report.metadata["languages"];
  const dependencies = report.metadata["dependencies"];
  const docs = report.metadata["docs"];
  const readme = report.metadata["readme"];
  const setup = report.metadata["setup"];
  const contribution = report.metadata["contribution"];
  const onboarding = report.metadata["onboarding"];
  lines.push(`## Pathway v${safeVersion} \u2014 Repository Onboarding Report`);
  lines.push("");
  lines.push("### Repository Overview");
  lines.push(`- **Repository:** ${repoName}`);
  lines.push(
    `- **Scan status:** ${report.truncated ? `Truncated (${escapeMarkdown(report.truncationReason ?? "limit reached")})` : "Completed"}`
  );
  lines.push(`- **Files discovered:** ${report.stats.filesScanned}`);
  lines.push(`- **Directories discovered:** ${report.stats.directoriesScanned}`);
  lines.push(`- **Max depth reached:** ${report.stats.maxDepthReached}`);
  if (structure !== void 0 && structure.patterns.length > 0) {
    lines.push(`- **Layout patterns:** ${safeList(structure.patterns)}`);
  }
  lines.push("");
  lines.push("### Languages and Technologies");
  if (languages !== void 0 && languages.languages.length > 0) {
    for (const lang of languages.languages.slice(0, 8)) {
      lines.push(`- ${escapeMarkdown(lang.language)}: ${lang.fileCount} files (${lang.percentage}%)`);
    }
  } else {
    lines.push("- None detected");
  }
  if (languages !== void 0 && languages.primaryLanguageNote !== void 0) {
    lines.push(`- **Primary language:** ${escapeMarkdown(languages.primaryLanguageNote)}`);
  }
  if (languages !== void 0 && languages.frameworks.length > 0) {
    lines.push(
      `- **Framework indicators:** ${safeList(languages.frameworks.map((f) => `${f.name} (${f.source})`))}`
    );
  }
  if (languages !== void 0 && languages.buildSystemIndicators.length > 0) {
    lines.push(`- **Build-system indicators:** ${safeList(languages.buildSystemIndicators)}`);
  }
  lines.push("");
  lines.push("### Dependencies and Setup");
  if (dependencies !== void 0) {
    lines.push(`- **Package manager:** ${safeList(dependencies.packageManagers, "Not detected")}`);
    lines.push(`- **Manifests:** ${safeList(dependencies.manifests)}`);
    lines.push(`- **Lockfiles:** ${safeList(dependencies.lockfiles)}`);
    if (dependencies.ambiguousJsPackageManagers) {
      lines.push("- **Note:** Multiple JavaScript package manager indicators detected.");
    }
  }
  if (setup !== void 0) {
    if (setup.installCommand !== void 0) {
      lines.push(`- **Install:** ${escapeMarkdown(setup.installCommand)}`);
    }
    if (setup.devCommand !== void 0) {
      lines.push(`- **Dev/Start:** ${escapeMarkdown(setup.devCommand)}`);
    }
    if (setup.buildCommand !== void 0) {
      lines.push(`- **Build:** ${escapeMarkdown(setup.buildCommand)}`);
    }
    if (setup.testCommand !== void 0) {
      lines.push(`- **Test:** ${escapeMarkdown(setup.testCommand)}`);
    }
  }
  lines.push("");
  lines.push("### Documentation Analysis");
  if (docs !== void 0) {
    lines.push(
      `- README: ${boolText(docs.readme)} | LICENSE: ${boolText(docs.license)} | CONTRIBUTING: ${boolText(docs.contributing)} | CODE\\_OF\\_CONDUCT: ${boolText(docs.codeOfConduct)}`
    );
    lines.push(
      `- SECURITY: ${boolText(docs.security)} | Tests: ${boolText(docs.tests, "Detected", "Not detected")} | CI: ${boolText(docs.ciWorkflows, "Detected", "Not detected")} | .env.example: ${boolText(docs.envExample)}`
    );
  }
  if (readme !== void 0 && readme.found) {
    if (readme.title !== void 0) {
      lines.push(`- **README title:** ${escapeMarkdown(readme.title)}`);
    }
    if (readme.checks.length > 0) {
      const verified = readme.checks.filter((c) => c.status === "verified").length;
      const warnings = readme.checks.filter((c) => c.status === "warning").length;
      const unverified = readme.checks.filter((c) => c.status === "unverified").length;
      lines.push(
        `- **Static README checks:** ${verified} verified, ${warnings} warning, ${unverified} unverified`
      );
    }
  }
  lines.push("");
  lines.push("### Contribution Guidance");
  if (contribution !== void 0) {
    lines.push(`- **Available:** ${safeList(contribution.availableResources)}`);
    if (contribution.missingOptional.length > 0) {
      lines.push(`- **Missing optional:** ${safeList(contribution.missingOptional)}`);
    }
  }
  lines.push("");
  lines.push("### Beginner Roadmap");
  if (onboarding !== void 0 && onboarding.roadmap.length > 0) {
    for (const step of onboarding.roadmap) {
      lines.push(
        `${step.step}. **${escapeMarkdown(step.title)}** \u2014 ${escapeMarkdown(step.description)}`
      );
    }
  } else {
    lines.push("- Not generated");
  }
  lines.push("");
  lines.push("### Onboarding Readiness");
  if (onboarding !== void 0) {
    const { readiness } = onboarding;
    lines.push(`**Score:** ${readiness.score}/${readiness.maxScore} (rubric v${escapeMarkdown(readiness.rubricVersion)})`);
    lines.push("");
    lines.push("| Dimension | Score | Status |");
    lines.push("| --- | --- | --- |");
    for (const dim of readiness.dimensions) {
      lines.push(
        `| ${escapeMarkdown(dim.name)} | ${dim.score}/${dim.maxScore} | ${escapeMarkdown(dim.status)} |`
      );
    }
    lines.push("");
    lines.push(`> ${escapeMarkdown(readiness.disclaimer)}`);
    if (readiness.workspaceContext !== void 0) {
      lines.push(`> **Workspace context:** ${escapeMarkdown(readiness.workspaceContext)}`);
    }
  }
  lines.push("");
  lines.push("### Important Recommendations");
  const actionable = report.findings.filter((f) => f.severity !== "info");
  if (actionable.length === 0 && report.warnings.length === 0) {
    lines.push("- No warnings or scan errors detected.");
  } else {
    for (const finding of actionable.slice(0, 10)) {
      const rec = finding.recommendation !== void 0 ? ` (${escapeMarkdown(finding.recommendation)})` : "";
      lines.push(
        `- **${escapeMarkdown(finding.severity)}** \u2014 ${escapeMarkdown(finding.title)}: ${escapeMarkdown(finding.message)}${rec}`
      );
    }
    for (const warning of report.warnings.slice(0, 10)) {
      lines.push(
        `- **scan:${escapeMarkdown(warning.code)}** \u2014 ${escapeMarkdown(warning.relativePath)}: ${escapeMarkdown(warning.message)}`
      );
    }
  }
  return `${lines.join("\n")}
`;
}

// src/action/runner.ts
async function runAction(env = process.env, version = "0.1.0") {
  const inputs = parseActionInputs(env);
  const targetPath = await resolveWorkspaceScanPath(env, inputs.scanPath);
  const report = await scanRepository(targetPath);
  const readinessScore = getReadinessScore(report);
  const findingsCount = report.findings.length;
  const runnerTemp = env["RUNNER_TEMP"]?.trim();
  const reportTempDir = runnerTemp !== void 0 && runnerTemp.length > 0 ? runnerTemp : os.tmpdir();
  const reportPath = await writeJsonReportFile(reportTempDir, report);
  let summaryWritten = false;
  const summaryFile = env["GITHUB_STEP_SUMMARY"]?.trim();
  if (inputs.writeSummary && summaryFile !== void 0 && summaryFile.length > 0) {
    const markdown = formatStepSummary(report, version);
    await writeStepSummaryFile(summaryFile, markdown);
    summaryWritten = true;
  }
  const outputFile = env["GITHUB_OUTPUT"]?.trim();
  if (outputFile !== void 0 && outputFile.length > 0) {
    await writeActionOutput(outputFile, "readiness-score", String(readinessScore));
    await writeActionOutput(outputFile, "findings-count", String(findingsCount));
    await writeActionOutput(outputFile, "report-path", reportPath);
  }
  const evaluation = evaluateFailurePolicy(report, inputs);
  return {
    outputs: {
      readinessScore,
      findingsCount,
      reportPath
    },
    evaluation,
    summaryWritten
  };
}

// src/action/index.ts
var actionVersion = "0.1.0".length > 0 ? "0.1.0" : "0.1.0";
async function main() {
  try {
    const result = await runAction(process.env, actionVersion);
    process.stdout.write(
      `Pathway scan complete. Readiness score: ${result.outputs.readinessScore}/100, findings: ${result.outputs.findingsCount}, report: ${result.outputs.reportPath}
`
    );
    if (result.evaluation.shouldFail) {
      const reason = result.evaluation.reason ?? "Pathway failure policy triggered.";
      process.stdout.write(`::error::${escapeWorkflowCommandData(reason)}
`);
      process.exitCode = 1;
    }
  } catch (error) {
    const message = error instanceof PathwayError ? `[${error.code}] ${error.message}` : error instanceof Error ? error.message : "An unexpected error occurred while running the Pathway action.";
    process.stdout.write(`::error::${escapeWorkflowCommandData(message)}
`);
    process.exitCode = 1;
  }
}
await main();

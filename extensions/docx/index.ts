import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { Type } from 'typebox';
import * as path from 'node:path';
import * as os from 'node:os';
import { runPython, ensureTmpDir } from './utils';

/**
 * docx extension — single tool for unpack → edit XML → pack, or create new .docx.
 * Reading .docx is handled transparently by the enhanced `read` tool.
 *
 * Tool:
 *   docx_edit — unpack .docx for editing, pack back, or create new
 */
export default function (pi: ExtensionAPI) {
  const extDir = path.join(os.homedir(), '.pi', 'agent', 'extensions', 'docx');

  pi.registerTool({
    name: 'docx_edit',
    label: 'Edit DOCX',
    description: `Work with .docx (Word) documents: unpack for editing, pack edited XML back, or create new documents.

**Actions:**
- \`unpack\` — Decompress a .docx file into XML files for editing. Key files after unpacking: word/document.xml (main body), word/styles.xml, word/numbering.xml, word/comments.xml, word/header*.xml, word/footer*.xml, [Content_Types].xml.
- \`pack\` — Recompress an unpacked directory back into a valid .docx file. Validates required files.
- \`create\` — Generate a template for creating a new .docx document.

**Typical edit workflow:**
1. \`docx_edit action="unpack" path="doc.docx"\` → XML directory
2. Read/edit XML files (word/document.xml is the main content)
3. \`docx_edit action="pack" dir="unpacked/" output="doc_edited.docx"\`

**Reading .docx is NOT needed — use the regular \`read\` tool, it auto-extracts .docx as markdown.**`,
    promptSnippet: 'Unpack, pack, or create .docx Word documents',
    promptGuidelines: [
      'Use docx_edit action="unpack" to prepare a .docx for editing, then docx_edit action="pack" to save',
      'Use docx_edit action="create" to get a template for new documents (JS with docx-js, or Python zero-deps)',
      'To READ a .docx, use the regular read tool — it handles .docx automatically as markdown',
      'Most edits happen in word/document.xml — change text, add paragraphs, etc.',
    ],

    parameters: Type.Object({
      // Common
      action: Type.String({
        description: 'What to do: unpack (decompress for editing), pack (recompress to .docx), create (get creation template)',
      }),
      // unpack
      path: Type.Optional(
        Type.String({ description: 'Path to .docx file (for unpack/create action)' }),
      ),
      output_dir: Type.Optional(
        Type.String({ description: 'Directory to extract files into (unpack). Default: .pi/tmp/{name}_unpacked/' }),
      ),
      // pack
      dir: Type.Optional(
        Type.String({ description: 'Path to unpacked XML directory (for pack action)' }),
      ),
      output: Type.Optional(
        Type.String({ description: 'Output .docx path (for pack/create action)' }),
      ),
      validate_only: Type.Optional(
        Type.Boolean({ description: 'Only validate without building (pack action). Default: false' }),
      ),
      // create
      approach: Type.Optional(
        Type.String({ description: 'Creation approach: auto (detect best), js (docx-js), python (zero-deps). Default: auto' }),
      ),
    }),

    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      const cwd = ctx.cwd ?? process.cwd();
      const action = params.action || 'unpack';

      if (signal?.aborted) throw new Error('Operation aborted');

      // ── Unpack ──────────────────────────────────────────────
      if (action === 'unpack') {
        if (!params.path) throw new Error('Missing required parameter: path');
        const filePath = path.resolve(cwd, params.path);
        const baseName = path.basename(params.path, '.docx');
        const outputDir = params.output_dir
          ? path.resolve(cwd, params.output_dir)
          : path.join(ensureTmpDir(cwd), `${baseName}_unpacked`);

        const { stdout } = await runPython(extDir, 'docx_unpack.py', [filePath, outputDir], 15000, signal);
        return {
          content: [{ type: 'text', text: stdout }],
          details: { action: 'unpack', outputDir: path.relative(cwd, outputDir), filePath: path.relative(cwd, filePath) },
        };
      }

      // ── Pack ────────────────────────────────────────────────
      if (action === 'pack') {
        if (!params.dir) throw new Error('Missing required parameter: dir');
        if (!params.output) throw new Error('Missing required parameter: output');

        const dirPath = path.resolve(cwd, params.dir);
        const outputPath = path.resolve(cwd, params.output);
        const args = [dirPath, outputPath];
        if (params.validate_only) args.push('--validate-only');

        const { stdout } = await runPython(extDir, 'docx_pack.py', args, 15000, signal);
        return {
          content: [{ type: 'text', text: stdout }],
          details: {
            action: 'pack',
            dir: path.relative(cwd, dirPath),
            output: path.relative(cwd, outputPath),
            validateOnly: !!params.validate_only,
          },
        };
      }

      // ── Create ──────────────────────────────────────────────
      if (action === 'create') {
        if (!params.output) throw new Error('Missing required parameter: output');
        const outputPath = path.resolve(cwd, params.output);
        const approach = params.approach || 'auto';

        // Check if docx-js is available
        let hasDocxJs = false;
        try {
          require.resolve('docx');
          hasDocxJs = true;
        } catch { /* not installed */ }

        const filename = path.basename(params.output);

        const jsTemplate = `// Save as create_docx.js and run: node create_docx.js
const fs = require('fs');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  Header, Footer, AlignmentType, HeadingLevel, PageNumber, PageBreak,
  TableOfContents, BorderStyle, WidthType, ShadingType, ImageRun,
  LevelFormat, ExternalHyperlink, Bookmark, PageOrientation,
  TabStopType, TabStopPosition,
} = require('docx');

const doc = new Document({
  styles: {
    default: { document: { run: { font: 'Arial', size: 24 } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { size: 32, bold: true, font: 'Arial' },
        paragraph: { spacing: { before: 240, after: 240 }, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { size: 28, bold: true, font: 'Arial' },
        paragraph: { spacing: { before: 180, after: 180 }, outlineLevel: 1 } },
    ],
  },
  sections: [{
    properties: {
      page: {
        size: { width: 12240, height: 15840 },
        margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
      },
    },
    headers: {
      default: new Header({ children: [new Paragraph({ children: [new TextRun('Header Text')] })] }),
    },
    footers: {
      default: new Footer({ children: [new Paragraph({
        children: [new TextRun('Page '), new TextRun({ children: [PageNumber.CURRENT] })],
      })] }),
    },
    children: [
      new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun('Document Title')] }),
      new Paragraph({ children: [new TextRun('Hello, world!')] }),
    ],
  }],
});

Packer.toBuffer(doc).then(buffer => {
  fs.writeFileSync('${filename}', buffer);
  console.log('Created: ${filename} (' + buffer.length + ' bytes)');
});
`;

        const pythonTemplate = `# Save as create_docx.py and run: python create_docx.py
import zipfile

output = '${filename}'

content_types = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>'''

rels = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>'''

doc_rels = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
</Relationships>'''

document = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
      <w:r><w:t>Document Title</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t xml:space="preserve">Hello, world! Edit this document and add more content.</w:t></w:r>
    </w:p>
  </w:body>
</w:document>'''

with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as zf:
    zf.writestr('[Content_Types].xml', content_types)
    zf.writestr('_rels/.rels', rels)
    zf.writestr('word/document.xml', document)
    zf.writestr('word/_rels/document.xml.rels', doc_rels)

print(f'Created: {output}')
`;

        if (approach === 'js' || (approach === 'auto' && hasDocxJs)) {
          if (!hasDocxJs) {
            return {
              content: [{
                type: 'text',
                text: `docx-js is not installed. Run:\n\n    npm install -g docx\n\nThen use the JS template below.\n\n---\n## JS Template (save as create_docx.js)\n\n\`\`\`javascript\n${jsTemplate}\`\`\``,
              }],
              details: { action: 'create', approach: 'js', hasDocxJs: false },
            };
          }
          return {
            content: [{
              type: 'text',
              text: `## Creating .docx with docx-js\n\n**Output:** \`${filename}\`\n\ndocx-js is available. Save as create_docx.js, customize the \`children\` array, then:\n\n    node create_docx.js\n\n\`\`\`javascript\n${jsTemplate}\`\`\``,
            }],
            details: { action: 'create', approach: 'js', hasDocxJs: true },
          };
        }

        // Python approach
        return {
          content: [{
            type: 'text',
            text: `## Creating .docx with Python (zero deps)\n\n**Output:** \`${filename}\`\n\nSave as create_docx.py, customize the XML in \`document\`, then:\n\n    python create_docx.py\n\nFor complex documents (tables, TOC, images), install docx-js:\`npm install -g docx\`\n\n\`\`\`python\n${pythonTemplate}\`\`\``,
          }],
          details: { action: 'create', approach: 'python', hasDocxJs },
        };
      }

      throw new Error(`Unknown action: ${action}. Use one of: unpack, pack, create.`);
    },
  });
}

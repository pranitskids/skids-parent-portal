import { expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/workspaces/parent/AddChild.tsx', import.meta.url), 'utf8');

it('keeps QR controls and manual Add Child controls in the Parent UI', () => {
  expect(source).toContain('Scan QR Code');
  expect(source).toContain('Upload QR Code');
  expect(source).toContain('ref={uploadRef}');
  expect(source).toContain('ref={videoRef}');
  expect(source).toContain('id="ac-school"');
  expect(source).toContain('id="ac-adm"');
  expect(source).toContain("id=\"ac-dob\"");
  expect(source).toContain("api.parent().addChildByQr");
  expect(source).toContain('onLinked()');
});

it('keeps camera cleanup and QR error handling in the restored flow', () => {
  expect(source).toContain('stream?.getTracks().forEach((track) => track.stop())');
  expect(source).toContain('This is not a recognised SKIDS child QR code.');
  expect(source).toContain('Camera access is unavailable.');
  expect(source).toContain('No valid QR code was found in that image.');
  expect(source).toContain('Cancel QR verification');
  expect(source).toContain('Close QR scanner');
});

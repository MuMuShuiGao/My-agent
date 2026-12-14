// Uploads of a session (POST /upload): their limit, their image types, and the materialized copies the model reads.
// The bytes live in the session's `Files` (space `uploads`); a message's attachments are written as plain files to the
// machine where the receiving conversation works before the message is admitted.
import { execFile } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { type Ctx, type Ref, safeFileName } from "@p2/app/v1";
import { FILE_CHUNK, type FileInfo, type Files } from "@p2/app/v1/node";

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const IMAGE_TYPES: Record<string, string> = {
	png: "image/png",
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	gif: "image/gif",
	webp: "image/webp",
};

/** The image type of a file name (images may go to the model inline), else `undefined`. */
export function imageType(name: string): string | undefined {
	return IMAGE_TYPES[name.split(".").pop()?.toLowerCase() ?? ""];
}

/** An upload's path in the space `uploads`, and its materialized copies' file name: `<id>-<safe name>`. */
export function uploadPath(id: string, name: string): string {
	return `${id}-${safeFileName(name)}`;
}

// Windows ignores the owner/group distinction in mode bits. Protect the session directory before any
// staging file exists. Files inherit read/write, without the directory's execute and traversal rights.
const protectUploads = `
$ErrorActionPreference = 'Stop'
$dir = [IO.DirectoryInfo]::new($env:P2_UPLOAD_DIRECTORY)
if ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unexpected upload directory link' }
$user = [Security.Principal.WindowsIdentity]::GetCurrent().User
$acl = [Security.AccessControl.DirectorySecurity]::new()
$acl.SetAccessRuleProtection($true, $false)
$acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($user, 'FullControl', 'Allow'))
$acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($user, 'Read, Write', 'ObjectInherit', 'InheritOnly', 'Allow'))
$dir.SetAccessControl($acl)
if (!$dir.GetAccessControl().AreAccessRulesProtected) { throw 'Cannot protect upload directory' }
`;

/** Establishes local upload permissions once for the batch, including before reuse of a cached copy. */
export async function prepareUploadDirectory(directory: string): Promise<void> {
	await mkdir(directory, { recursive: true, mode: 0o700 });
	if (process.platform !== "win32") return;
	const powershell = join(
		process.env.SystemRoot ?? "C:\\Windows",
		"System32",
		"WindowsPowerShell",
		"v1.0",
		"powershell.exe",
	);
	await promisify(execFile)(powershell, ["-NoProfile", "-NonInteractive", "-Command", protectUploads], {
		env: { ...process.env, P2_UPLOAD_DIRECTORY: directory },
		windowsHide: true,
	});
}

/** Stages and renames the upload in the prepared directory so readers never see a partial copy. */
export async function materializeLocally(
	files: Ref<typeof Files>,
	file: FileInfo,
	directory: string,
	ctx: Ctx,
): Promise<string> {
	const path = join(directory, file.path);
	const existing = await stat(path).catch(() => undefined);
	if (existing?.isFile() && existing.size === file.size) return path;
	const staging = `${path}.${crypto.randomUUID()}.partial`;
	const output = createWriteStream(staging, { flags: "wx", mode: 0o600 });
	try {
		for (let offset = 0; offset < file.size; ) {
			const bytes = await files.read({ id: file.id, offset, length: FILE_CHUNK }, ctx);
			if (!bytes.length) throw new Error(`Upload ${file.path} changed while read`);
			if (!output.write(bytes)) await new Promise<void>((resolve) => output.once("drain", () => resolve()));
			offset += bytes.length;
		}
		await new Promise<void>((resolve, reject) =>
			output.end((error?: Error | null) => (error ? reject(error) : resolve())),
		);
		await rename(staging, path);
	} catch (error) {
		output.destroy();
		await rm(staging, { force: true });
		throw error;
	}
	return path;
}

export class UploadError extends Error {
	readonly status: number;
	constructor(status: number, message: string) {
		super(message);
		this.status = status;
	}
}

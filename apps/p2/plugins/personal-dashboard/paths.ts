// 使用一致的目录键匹配工作区和 Codex 会话。
export function folderKey(path: string) {
	const plain = path.replace(/^\\\\\?\\/, "");
	return /^[A-Za-z]:[\\/]/.test(plain)
		? plain.replaceAll("\\", "/").replace(/\/$/, "").toLowerCase()
		: plain.replace(/(?<=.)\/$/, "");
}

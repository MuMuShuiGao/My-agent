// 原文按需读取，方便把看板摘录和 Brain 当前内容对照。
import { BACKGROUND_CONTEXT, live } from "@p2/app/v1";
import { useComposerState, useObject } from "@p2/app/v1/web";
import { useState } from "react";
import { Desk } from "./contract.ts";

export function BrainNote({ path }: { path: string }) {
	const desk = live(useObject(Desk, {}));
	const { fail } = useComposerState();
	const [text, show] = useState<string>();
	const [loading, setLoading] = useState(false);
	const toggle = async () => {
		if (text !== undefined) {
			show(undefined);
			return;
		}
		if (!desk || loading) return;
		setLoading(true);
		try {
			show((await desk.readNote({ note: path }, BACKGROUND_CONTEXT)).text);
		} catch (error) {
			fail(error);
		} finally {
			setLoading(false);
		}
	};
	return (
		<div className="today-brain-note">
			<button
				type="button"
				className="button"
				aria-expanded={text !== undefined}
				disabled={!desk || loading}
				onClick={toggle}
			>
				{text !== undefined ? "收起原文" : "查看原文"}
			</button>
			{text !== undefined && <pre className="today-evidence">{text || "空文件"}</pre>}
		</div>
	);
}

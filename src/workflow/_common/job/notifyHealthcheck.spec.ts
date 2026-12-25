import { MAX_BODY_CHARS, pingHealthcheck, redactSecrets } from "./notifyHealthcheck";

const url = "https://hc-ping.com/abc";
const ok = () => jest.fn().mockResolvedValue({ ok: true, status: 200 });

describe("pingHealthcheck", () => {
    it("does nothing without a URL", async () => {
        const fetchFn = ok();
        expect(await pingHealthcheck({ url: undefined, success: true, fetchFn })).toEqual({ status: "skipped" });
        expect(fetchFn).not.toHaveBeenCalled();
    });

    it("pings the URL on success and /fail on failure", async () => {
        const fetchFn = ok();
        await pingHealthcheck({ url, success: true, fetchFn });
        await pingHealthcheck({ url: `${url}/`, success: false, fetchFn });
        expect(fetchFn.mock.calls.map(call => call[0])).toEqual([url, `${url}/fail`]);
    });

    it("sends the end of a long body", async () => {
        const fetchFn = ok();
        await pingHealthcheck({ url, success: false, body: "x".repeat(MAX_BODY_CHARS) + "FIN", fetchFn });
        const { body } = fetchFn.mock.calls[0][1];
        expect(body).toHaveLength(MAX_BODY_CHARS);
        expect(body.endsWith("FIN")).toBe(true);
    });

    it("retries then reports the failure without throwing", async () => {
        const fetchFn = jest.fn().mockRejectedValue(new Error("réseau coupé"));
        expect(await pingHealthcheck({ url, success: true, fetchFn })).toEqual({ status: "failed", reason: "réseau coupé" });
        expect(fetchFn).toHaveBeenCalledTimes(3);
    });
});

describe("redactSecrets", () => {
    it("masks connection string credentials and secret values", () => {
        const text = "postgresql://writer:s3cr3t@db:5432/x password=hunter2 token=abcdef";
        const redacted = redactSecrets(text, { DB_PASSWORD_WRITER: "hunter2", REVALIDATE_SECRET: "abcdef", DB_NAME: "x" });
        expect(redacted).toBe("postgresql://***@db:5432/x password=*** token=***");
    });
});
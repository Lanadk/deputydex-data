import { warmFrontCache } from "./warmFrontCache";

const URL = "http://front.test/api/cache/warm";
const SECRET = "s3cr3t";

const fakeFetch = (impl: () => Promise<Partial<Response>>) =>
    jest.fn(impl) as unknown as jest.MockedFunction<typeof fetch>;
const jsonResponse = (status: number, body: unknown): Partial<Response> =>
    ({ ok: status < 400, status, json: async () => body });

describe("warmFrontCache", () => {
    it("demande au front de préchauffer son cache", async () => {
        const fetchFn = fakeFetch(async () => jsonResponse(202, { started: true }));

        expect(await warmFrontCache({ url: URL, secret: SECRET, fetchFn })).toEqual({ status: "started" });
        expect(fetchFn).toHaveBeenCalledWith(URL, expect.objectContaining({
            method: "POST",
            headers: { Authorization: `Bearer ${SECRET}` },
        }));
    });

    it("rapporte un préchauffage non relancé (déjà fait aujourd'hui, ou en cours)", async () => {
        const fetchFn = fakeFetch(async () => jsonResponse(200, { started: false, reason: "done-today" }));

        expect(await warmFrontCache({ url: URL, secret: SECRET, fetchFn })).toEqual({ status: "not-started", reason: "done-today" });
    });

    it("ignore l'étape sans configuration (poste local), sans appeler le front", async () => {
        const fetchFn = fakeFetch(async () => jsonResponse(202, { started: true }));

        expect((await warmFrontCache({ url: undefined, secret: SECRET, fetchFn })).status).toBe("skipped");
        expect((await warmFrontCache({ url: URL, secret: "", fetchFn })).status).toBe("skipped");
        expect(fetchFn).not.toHaveBeenCalled();
    });

    it("échoue si le front refuse", async () => {
        const fetchFn = fakeFetch(async () => jsonResponse(401, { error: "Unauthorized" }));

        expect(await warmFrontCache({ url: URL, secret: SECRET, fetchFn })).toEqual({ status: "failed", reason: "le front a répondu 401" });
    });

    it("échoue si le front ne répond pas", async () => {
        const fetchFn = fakeFetch(async () => { throw new Error("connect ECONNREFUSED"); });

        expect(await warmFrontCache({ url: URL, secret: SECRET, fetchFn })).toEqual({ status: "failed", reason: "connect ECONNREFUSED" });
    });
});

const ADMIN_API_BASE = process.env.INDIA_LGD_API_BASE_URL || "https://india-lgd-index-api.vercel.app/v1";
const ADMIN_CACHE_MS = 24 * 60 * 60 * 1000;
let statesCache = null;
let statesRequest = null;
const districtCache = new Map();

async function getAdministrativeData(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Administrative directory returned ${response.status}`);
  const body = await response.json();
  if (body.success !== true || !Array.isArray(body.data)) throw new Error("Administrative directory returned an invalid response.");
  return body;
}

const getStates = async (_req, res) => {
  try {
    if (statesCache && statesCache.expiresAt > Date.now()) return res.status(200).json(statesCache.data);
    if (!statesRequest) {
      statesRequest = getAdministrativeData(`${ADMIN_API_BASE}/states`).then((body) => {
        statesCache = { expiresAt: Date.now() + ADMIN_CACHE_MS, data: { success: true, states: body.data, meta: body.meta } };
        return statesCache.data;
      }).finally(() => { statesRequest = null; });
    }
    const data = await statesRequest;
    return res.status(200).json(data);
  } catch (error) {
    console.error("Administrative state lookup error:", error.message);
    return res.status(502).json({ success: false, message: "State list is unavailable. Please retry." });
  }
};

const getDistricts = async (req, res) => {
  const { state } = req.query;
  if (!/^\d+$/.test(String(state || ""))) {
    return res.status(400).json({ success: false, message: "A valid state code is required." });
  }
  try {
    const cached = districtCache.get(state);
    if (cached && cached.expiresAt > Date.now()) return res.status(200).json(cached.data);
    let pending = districtCache.get(`pending:${state}`)?.promise;
    if (!pending) {
      pending = getAdministrativeData(`${ADMIN_API_BASE}/districts?state=${encodeURIComponent(state)}`).then((body) => {
        const data = { success: true, state, districts: body.data, meta: body.meta };
        districtCache.set(state, { expiresAt: Date.now() + ADMIN_CACHE_MS, data });
        return data;
      }).finally(() => { districtCache.delete(`pending:${state}`); });
      districtCache.set(`pending:${state}`, { promise: pending });
    }
    const data = await pending;
    return res.status(200).json(data);
  } catch (error) {
    console.error("Administrative district lookup error:", error.message);
    return res.status(502).json({ success: false, message: "District list is unavailable. Please retry." });
  }
};

const lookupPincode = async (req, res) => {
  const { pincode } = req.params;
  if (!/^\d{6}$/.test(pincode)) {
    return res.status(400).json({ success: false, message: "Enter a valid six-digit Indian PIN code." });
  }

  try {
    const response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Postal lookup returned ${response.status}`);
    const data = await response.json();
    const result = data?.[0];
    if (result?.Status !== "Success" || !Array.isArray(result.PostOffice) || result.PostOffice.length === 0) {
      return res.status(404).json({ success: false, message: "No post offices were found for this PIN code." });
    }

    const locations = result.PostOffice.map((office) => ({
      name: office.Name,
      district: office.District,
      state: office.State,
      pincode: office.Pincode || office.PINCode || pincode,
      branchType: office.BranchType || "",
    }));
    return res.status(200).json({ success: true, count: locations.length, locations });
  } catch (error) {
    console.error("PIN lookup error:", error.message);
    return res.status(502).json({ success: false, message: "Postal PIN lookup is unavailable. Please try again or enter the address manually." });
  }
};

module.exports = { lookupPincode, getStates, getDistricts };

import api from "./api";

let statesRequest;
const districtRequests = new Map();

export function getIndianStates() {
  if (!statesRequest) {
    statesRequest = api.get("/locations/states").then((response) => response.data.states).catch((error) => {
      statesRequest = null;
      throw error;
    });
  }
  return statesRequest;
}

export function getIndianDistricts(stateCode) {
  if (!districtRequests.has(stateCode)) {
    const request = api.get("/locations/districts", { params: { state: stateCode } })
      .then((response) => response.data.districts)
      .catch((error) => {
        districtRequests.delete(stateCode);
        throw error;
      });
    districtRequests.set(stateCode, request);
  }
  return districtRequests.get(stateCode);
}

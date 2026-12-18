import { useEffect, useState } from "react";
import api from "../../services/api";
import { getIndianDistricts, getIndianStates } from "../../services/indiaLocationService";

const emptyAddress = { name: "", phone: "", street: "", locality: "", city: "", state: "", postalCode: "", country: "India" };
const initialForm = {
  pickupAddress: { ...emptyAddress },
  deliveryAddress: { ...emptyAddress },
  packageDetails: { description: "", weight: "", quantity: "1", packageType: "parcel" },
  specialInstructions: "",
};

function usePinLookup(pincode) {
  const [lookup, setLookup] = useState({ loading: false, locations: [], error: "" });
  useEffect(() => {
    if (!/^\d{6}$/.test(pincode)) {
      setLookup({ loading: false, locations: [], error: "" });
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLookup({ loading: true, locations: [], error: "" });
      try {
        const response = await api.get(`/locations/pincode/${pincode}`, { signal: controller.signal });
        setLookup({ loading: false, locations: response.data.locations || [], error: "" });
      } catch (error) {
        if (controller.signal.aborted) return;
        setLookup({ loading: false, locations: [], error: error.response?.data?.message || "PIN lookup failed. You can enter the locality and address manually." });
      }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [pincode]);
  return lookup;
}

const normalizeName = (value) => String(value || "").trim().toLocaleLowerCase();

function useDistrictLookup(stateName, states, retryKey) {
  const stateRecord = states.find((state) => normalizeName(state.name) === normalizeName(stateName));
  const [lookup, setLookup] = useState({ loading: false, districts: [], error: "" });
  useEffect(() => {
    let active = true;
    if (!stateRecord?.code) {
      setLookup({ loading: false, districts: [], error: "" });
      return () => { active = false; };
    }
    setLookup((current) => ({ ...current, loading: true, error: "" }));
    getIndianDistricts(stateRecord.code).then((districts) => {
      if (active) setLookup({ loading: false, districts, error: "" });
    }).catch((error) => {
      if (active) setLookup({ loading: false, districts: [], error: error.response?.data?.message || "District list is unavailable. Please retry." });
    });
    return () => { active = false; };
  }, [stateRecord?.code, retryKey]);
  return { ...lookup, stateRecord };
}

function AddressSection({ addressKey, title, index, form, states, statesLoading, statesError, retryStates, districtLookup, retryDistricts, pinLookup, onUpdateAddress, onSelectPostOffice }) {
  const address = form[addressKey];
  const districtNames = districtLookup.districts.map((district) => district.name);
  const matchingDistrict = districtNames.find((district) => normalizeName(district) === normalizeName(address.city));
  const selectedPostOfficeIndex = pinLookup.locations.findIndex((location) => location.name === address.locality);
  const cityOptions = [...districtNames];
  if (address.city && !matchingDistrict && address.locality) cityOptions.push(address.city);

  return (
    <fieldset className="shipment-fieldset">
      <legend><span className="form-index">0{index}</span>{title}</legend>
      <div className="shipment-field-grid">
        <label className="shipment-field"><span>CONTACT NAME <i>*</i></span><input required value={address.name} onChange={(event) => onUpdateAddress(addressKey, "name", event.target.value)} autoComplete="off" /></label>
        <label className="shipment-field"><span>PHONE <i>*</i></span><input required inputMode="tel" value={address.phone} onChange={(event) => onUpdateAddress(addressKey, "phone", event.target.value)} autoComplete="off" /></label>
        <label className="shipment-field field-wide"><span>STREET ADDRESS <i>*</i></span><input required value={address.street} onChange={(event) => onUpdateAddress(addressKey, "street", event.target.value)} autoComplete="off" /></label>
        <label className="shipment-field"><span>LOCALITY</span><input value={address.locality} onChange={(event) => onUpdateAddress(addressKey, "locality", event.target.value)} autoComplete="off" /></label>
        <label className="shipment-field"><span>STATE / UNION TERRITORY <i>*</i></span><input required list={`${addressKey}-state-options`} value={address.state} onChange={(event) => onUpdateAddress(addressKey, "state", event.target.value)} autoComplete="off" placeholder={statesLoading ? "Loading states…" : "Type to search states"} disabled={statesLoading && states.length === 0} /><datalist id={`${addressKey}-state-options`}>{states.map((state) => <option key={state.code} value={state.name} />)}</datalist></label>
        <label className="shipment-field"><span>CITY / DISTRICT <i>*</i></span><select required value={matchingDistrict || (cityOptions.includes(address.city) ? address.city : "")} onChange={(event) => onUpdateAddress(addressKey, "city", event.target.value)} disabled={!districtLookup.stateRecord || districtLookup.loading || Boolean(districtLookup.error)}><option value="">{!districtLookup.stateRecord ? "Select a state first" : districtLookup.loading ? "Loading districts…" : "Select a district"}</option>{cityOptions.map((district, optionIndex) => <option key={`${district}-${optionIndex}`} value={district}>{district}</option>)}</select></label>
        <label className="shipment-field"><span>INDIAN PIN CODE <i>*</i></span><input required inputMode="numeric" maxLength={6} value={address.postalCode} onChange={(event) => onUpdateAddress(addressKey, "postalCode", event.target.value.replace(/\D/g, "").slice(0, 6))} autoComplete="postal-code" /></label>
      </div>
      {statesError && <p className="pin-lookup-error" role="alert">{statesError} <button type="button" className="text-button" onClick={retryStates}>Retry states</button></p>}
      {districtLookup.error && <p className="pin-lookup-error" role="alert">{districtLookup.error} <button type="button" className="text-button" onClick={retryDistricts}>Retry districts</button></p>}
      {address.postalCode.length === 6 && <div className="pin-lookup-state" role="status">
        {pinLookup.loading && <span>Looking up PIN code…</span>}
        {pinLookup.error && <span className="pin-lookup-error">{pinLookup.error.toLowerCase().includes("no post offices") ? "No post office found. You can enter your PIN code manually." : `${pinLookup.error} You can enter your PIN code manually.`}</span>}
        {!pinLookup.loading && !pinLookup.error && pinLookup.locations.length === 0 && <span>No post office found. You can enter your PIN code manually.</span>}
        {!pinLookup.loading && !pinLookup.error && pinLookup.locations.length > 0 && <label className="shipment-field field-wide"><span>POST OFFICE / LOCALITY</span><select value={selectedPostOfficeIndex < 0 ? "" : String(selectedPostOfficeIndex)} onChange={(event) => {
          const selected = pinLookup.locations[Number(event.target.value)];
          const matchingState = states.find((state) => normalizeName(state.name) === normalizeName(selected?.state));
          if (selected?.name?.trim() && selected?.district?.trim() && matchingState) {
            onSelectPostOffice(addressKey, { ...selected, state: matchingState.name });
          }
        }}><option value="">Select a post office / locality</option>{pinLookup.locations.map((location, optionIndex) => <option key={`${location.name}-${optionIndex}`} value={String(optionIndex)}>{location.name} — {location.district}, {location.state}</option>)}</select></label>}
      </div>}
    </fieldset>
  );
}

function ShipmentForm({ onSubmit, submitting }) {
  const [form, setForm] = useState(initialForm);
  const [validationError, setValidationError] = useState("");
  const [states, setStates] = useState([]);
  const [statesLoading, setStatesLoading] = useState(true);
  const [statesError, setStatesError] = useState("");
  const [statesRetry, setStatesRetry] = useState(0);
  const [districtRetries, setDistrictRetries] = useState({ pickupAddress: 0, deliveryAddress: 0 });

  useEffect(() => {
    let active = true;
    setStatesLoading(true);
    setStatesError("");
    getIndianStates().then((items) => {
      if (active) setStates(items);
    }).catch((error) => {
      if (active) setStatesError(error.response?.data?.message || "State list is unavailable. Please retry.");
    }).finally(() => { if (active) setStatesLoading(false); });
    return () => { active = false; };
  }, [statesRetry]);

  const updateAddress = (group, field, value) => setForm((current) => ({
    ...current,
    [group]: field === "postalCode"
      ? { ...current[group], postalCode: value, locality: "" }
      : field === "state"
        ? { ...current[group], state: value, city: "", locality: "" }
      : { ...current[group], [field]: value },
  }));
  const selectPostOffice = (group, location) => {
    const matchingState = states.find((state) => normalizeName(state.name) === normalizeName(location.state));
    if (!matchingState || !location.name?.trim() || !location.district?.trim()) return;
    setForm((current) => ({ ...current, [group]: { ...current[group], locality: location.name, city: location.district, state: matchingState.name } }));
  };
  const updatePackage = (field, value) => setForm((current) => ({
    ...current, packageDetails: { ...current.packageDetails, [field]: value },
  }));
  const pickupLookup = usePinLookup(form.pickupAddress.postalCode);
  const deliveryLookup = usePinLookup(form.deliveryAddress.postalCode);
  const lookups = { pickupAddress: pickupLookup, deliveryAddress: deliveryLookup };
  const pickupDistricts = useDistrictLookup(form.pickupAddress.state, states, districtRetries.pickupAddress);
  const deliveryDistricts = useDistrictLookup(form.deliveryAddress.state, states, districtRetries.deliveryAddress);
  const districtLookups = { pickupAddress: pickupDistricts, deliveryAddress: deliveryDistricts };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (statesError || states.length === 0) {
      setValidationError("The state list is unavailable. Retry loading it before submitting.");
      return;
    }
    const addressFields = ["name", "phone", "street", "postalCode"];
    for (const [label, address] of [["Pickup", form.pickupAddress], ["Delivery", form.deliveryAddress]]) {
      if (addressFields.some((field) => !address[field].trim())) {
        setValidationError(`${label} address: complete every required field.`);
        return;
      }
      if (!/^\d{6}$/.test(address.postalCode)) {
        setValidationError(`${label} PIN code must contain exactly six digits.`);
        return;
      }
      if (!/^[+\d()\s.-]{7,20}$/.test(address.phone)) {
        setValidationError(`${label} phone number must contain 7–20 valid characters.`);
        return;
      }
      const state = states.find((item) => normalizeName(item.name) === normalizeName(address.state));
      if (!state) {
        setValidationError(`${label} address: select a valid state or union territory from the list.`);
        return;
      }
      const validDistrict = districtLookups[label === "Pickup" ? "pickupAddress" : "deliveryAddress"].districts.some((item) => normalizeName(item.name) === normalizeName(address.city));
      if (!validDistrict && !(address.locality && address.city)) {
        setValidationError(`${label} address: select a valid city or district for the selected state.`);
        return;
      }
    }
    if (!form.packageDetails.description.trim()) return setValidationError("Enter a package description.");
    if (!Number.isFinite(Number(form.packageDetails.weight)) || Number(form.packageDetails.weight) < 0.1) return setValidationError("Weight must be at least 0.1 kg.");
    if (!Number.isInteger(Number(form.packageDetails.quantity)) || Number(form.packageDetails.quantity) < 1) return setValidationError("Quantity must be a whole number of at least 1.");
    if (form.specialInstructions.length > 500) return setValidationError("Special instructions must be 500 characters or fewer.");

    setValidationError("");
    const created = await onSubmit({
      ...form,
      packageDetails: { ...form.packageDetails, weight: Number(form.packageDetails.weight), quantity: Number(form.packageDetails.quantity) },
      specialInstructions: form.specialInstructions.trim(),
    });
    if (created) setForm({ ...initialForm, pickupAddress: { ...emptyAddress }, deliveryAddress: { ...emptyAddress }, packageDetails: { ...initialForm.packageDetails } });
  };

  const addressFields = [["name", "CONTACT NAME"], ["phone", "PHONE"], ["street", "STREET ADDRESS"], ["city", "CITY / DISTRICT"], ["state", "STATE"], ["postalCode", "INDIAN PIN CODE"]];
  const addressSection = (key, title, index) => (
    <fieldset className="shipment-fieldset" key={key}>
      <legend><span className="form-index">0{index}</span>{title}</legend>
      <div className="shipment-field-grid">
        {addressFields.map(([field, label]) => (
          <label className={`shipment-field ${field === "street" ? "field-wide" : ""}`} key={field}>
            <span>{label} <i>*</i></span>
            <input required inputMode={field === "postalCode" || field === "phone" ? "numeric" : "text"} maxLength={field === "postalCode" ? 6 : undefined} value={form[key][field]} onChange={(event) => updateAddress(key, field, field === "postalCode" ? event.target.value.replace(/\D/g, "").slice(0, 6) : event.target.value)} autoComplete="off" />
          </label>
        ))}
      </div>
      {form[key].postalCode.length === 6 && <div className="pin-lookup-state" role="status">
        {lookups[key].loading && <span>Looking up PIN code…</span>}
        {lookups[key].error && <span className="pin-lookup-error">{lookups[key].error}</span>}
        {!lookups[key].loading && !lookups[key].error && lookups[key].locations.length > 0 && <label className="shipment-field field-wide"><span>POST OFFICE / LOCALITY</span><select value={form[key].locality} onChange={(event) => {
          const selected = lookups[key].locations.find((location) => location.name === event.target.value);
          setForm((current) => ({ ...current, [key]: { ...current[key], locality: selected?.name || "", city: selected?.district || "", state: selected?.state || current[key].state } }));
        }}><option value="">Select a post office / locality</option>{lookups[key].locations.map((location, optionIndex) => <option key={`${location.name}-${optionIndex}`} value={location.name}>{location.name} — {location.district}, {location.state}</option>)}</select></label>}
      </div>}
    </fieldset>
  );

  return (
    <form className="shipment-form" onSubmit={handleSubmit} noValidate>
      <AddressSection addressKey="pickupAddress" title="PICKUP ADDRESS" index={1} form={form} states={states} statesLoading={statesLoading} statesError={statesError} retryStates={() => setStatesRetry((value) => value + 1)} districtLookup={pickupDistricts} retryDistricts={() => setDistrictRetries((current) => ({ ...current, pickupAddress: current.pickupAddress + 1 }))} pinLookup={pickupLookup} onUpdateAddress={updateAddress} onSelectPostOffice={selectPostOffice} />
      <AddressSection addressKey="deliveryAddress" title="DELIVERY ADDRESS" index={2} form={form} states={states} statesLoading={statesLoading} statesError={statesError} retryStates={() => setStatesRetry((value) => value + 1)} districtLookup={deliveryDistricts} retryDistricts={() => setDistrictRetries((current) => ({ ...current, deliveryAddress: current.deliveryAddress + 1 }))} pinLookup={deliveryLookup} onUpdateAddress={updateAddress} onSelectPostOffice={selectPostOffice} />
      <fieldset className="shipment-fieldset">
        <legend><span className="form-index">03</span>PACKAGE DETAILS</legend>
        <div className="shipment-field-grid">
          <label className="shipment-field field-wide"><span>DESCRIPTION <i>*</i></span><input required maxLength="160" value={form.packageDetails.description} onChange={(event) => updatePackage("description", event.target.value)} placeholder="e.g. Product samples" /></label>
          <label className="shipment-field"><span>WEIGHT (KG) <i>*</i></span><input required type="number" min="0.1" step="0.1" value={form.packageDetails.weight} onChange={(event) => updatePackage("weight", event.target.value)} /></label>
          <label className="shipment-field"><span>QUANTITY <i>*</i></span><input required type="number" min="1" step="1" value={form.packageDetails.quantity} onChange={(event) => updatePackage("quantity", event.target.value)} /></label>
          <label className="shipment-field"><span>PACKAGE TYPE</span><select value={form.packageDetails.packageType} onChange={(event) => updatePackage("packageType", event.target.value)}>{["document", "parcel", "box", "fragile", "other"].map((type) => <option key={type} value={type}>{type.toUpperCase()}</option>)}</select></label>
          <label className="shipment-field field-wide"><span>SPECIAL INSTRUCTIONS</span><textarea maxLength="500" rows="3" value={form.specialInstructions} onChange={(event) => setForm((current) => ({ ...current, specialInstructions: event.target.value }))} placeholder="Optional handling notes" /></label>
        </div>
      </fieldset>
      {validationError && <p className="inline-error" role="alert">{validationError}</p>}
      <button className="dashboard-button" type="submit" disabled={submitting}>{submitting ? "SUBMITTING…" : "CREATE SHIPMENT"}<span aria-hidden="true">↗</span></button>
    </form>
  );
}

export default ShipmentForm;

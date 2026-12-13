const buildTripCode = (date, uuid) => {
  const datePart = String(date || "").slice(0, 10).replace(/-/g, "");
  const uuidPart = String(uuid || "").replace(/-/g, "").slice(0, 18).toUpperCase();

  if (!/^\d{8}$/.test(datePart) || uuidPart.length !== 18) {
    throw new Error("A valid trip date and UUID are required to build a trip code.");
  }

  return `TR-${datePart}-${uuidPart}`;
};

module.exports = { buildTripCode };

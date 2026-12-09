// Vercel serverless demo endpoint. Replace with authenticated cloud API
// when the home-side ecoNET agent and secure ingestion endpoint are implemented.
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    demo: true, online: true, boilerTemp: 67, waterTemp: 58,
    flueTemp: 94, burner: true, pump: true, fuel: 78,
    alarms: [], updatedAt: new Date().toISOString()
  });
};
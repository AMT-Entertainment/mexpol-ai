const materials = [
  {
    id: 'inox',
    name: '1.4301',
    aliases: [
      'stainless steel',
      'stainless',
      'Edelstahl',
      'stal nierdzewna',
      'nierdzewna',
      'inox',
      '1.4301',
      'AISI 304',
    ],
  },
  { id: 'al', name: 'Aluminium', aliases: ['aluminium', 'aluminum', 'aluminiowy', 'aluminiumlegierung'] },
  { id: 'steel', name: 'S235', aliases: ['steel', 'Stahl', 'stal', 'S235'] },
  { id: 'brass', name: 'CuZn', aliases: ['brass', 'Messing', 'mosiądz', 'CuZn'] },
]
const catalog = {
  spindle_rpm_min: 'rpm',
  spindle_rpm_max: 'rpm',
  max_tool_diameter: 'mm',
  coolant_pressure: 'bar',
  travel_x: 'mm',
  travel_y: 'mm',
  motor_power: 'kW',
  travel_z: 'mm',
}
const ops = {
  drilling: ['drilling', 'drill', 'Bohrer', 'bohren', 'wiercenie', 'wiertło', 'wiertła', 'Bohrung'],
  milling: ['milling', 'mill', 'fräsen', 'fräser', 'frezowanie', 'frez'],
  turning: ['turning', 'drehen', 'toczenie'],
}
module.exports = { materials, catalog, ops }

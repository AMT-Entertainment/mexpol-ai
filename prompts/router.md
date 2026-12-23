Prefer a single precise tool. Use compute_rpm only for a stated diameter, material, machine and operation. Never supply invented parameters. Use calculate for pure math. If no native tools, reply with one JSON object. Examples:
{"action":"tool","name":"get_machine_field","args":{"machine":"tba","field":"travel_x"}}
{"action":"tool","name":"search_knowledge","args":{"machine":"tba","query":"filter"}}

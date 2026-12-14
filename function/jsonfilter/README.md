node-red-node-jsonfilter
========================

A <a href="http://nodered.org" target="_new">Node-RED</a> node that filters a JSON
object using a list of literal strings and regular expressions.

Install
-------

Run the following command in your Node-RED user directory - typically `~/.node-red`

    npm install node-red-node-jsonfilter

Usage
-----

Configure the node with a list of patterns. Each pattern is either a **string**
(exact match) or a **regular expression** (matches anywhere, use `^`/`$` to anchor).

Choose what the patterns are tested against:

 - **Key names** at any depth, e.g. `temperature`
 - **Full key path** from the top of the object, e.g. `sensors.kitchen.temperature` or `items[0].id`
 - **Values** (strings, numbers, booleans, null, compared as text)
 - **Key, path or value**

and what to do with the matches:

 - **Keep** - output only the matching parts, keeping their parent structure
 - **Remove** - output the object with the matching parts removed

When a key or path matches, its whole value (including anything nested) is kept
or removed. If the input property is a string it is parsed as JSON first. An
option lets the node drop the message when the result is empty.

### Example

Patterns `id` (string) and `^temp` (regex), matching key names, in keep mode:

    {"id":7,"name":"kitchen","temp_c":21,"data":{"temp_f":70,"rh":40}}

becomes

    {"id":7,"temp_c":21,"data":{"temp_f":70}}

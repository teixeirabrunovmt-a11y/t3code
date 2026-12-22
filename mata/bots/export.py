import anim as a, sys
ids={'Gorila':'gorilla','Mico-leão':'lion-tamarin','Mandril':'mandrill','Bugio':'howler','Sagui':'marmoset','Imperador':'emperor','Orangotango':'orangutan','Chimpanzé':'chimpanzee'}
o='''/**
 * The facets of each monkey, drawn for this app: six corner coordinates and a color each.
 * Units are quarters of a pixel in a 112px square. Generated, so change the drawing, not the numbers.
 */
export const MONKEY_FACETS = {
'''
eyes='''/** `y` is where both eyes sit, `x` how far each is from the middle. */
export const MONKEY_EYES = {
'''
for k,i in ids.items():
    f='|'.join(' '.join(str(round((v+6)*4)) for v in t.reshape(-1))+' '+c[1:] for t,c in a.T[k])
    q=f"'{i}'" if '-' in i else i
    o+=f'  {q}:\n    "{f}",\n'
    e=a.A[k]['e'][0]; eyes+=f'  {q}: {{ x: {round((50-e[0])*4)}, y: {round((e[1]+6)*4)}, color: "{a.A[k]["eye"]}" }},\n'
open(sys.argv[1],'w',encoding='utf8',newline='\n').write(o+'} as const;\n\n'+eyes+'} as const;\n')

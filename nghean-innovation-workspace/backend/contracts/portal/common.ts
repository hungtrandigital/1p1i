/* Dùng chung cho hợp đồng của các module bên cổng. */
import {Type} from 'typebox';
import * as M from '../models.ts';
import {Empty, Version} from '../route.ts';

export const {orNull, line, words} = M, V = {version: Version}, Accepted = Empty, Token = Type.String({minLength: 20, maxLength: 200});

import React from 'react';
import {Image} from 'react-native';
import {isDark,useTheme} from './theme';

type BrandLogoProps={size?:number;brand?:'tjmuse'|'orstalogic';color?:string};

export default function BrandLogo({size=24,brand='tjmuse',color}:BrandLogoProps){
  const t=useTheme(),publisher=brand==='orstalogic';
  const tintColor=color??(isDark(t.bg)?publisher?'#F2F6FC':'#84C9FF':undefined);
  return <Image source={publisher?require('../../assets/brand/orstalogic.png'):require('../../assets/brand/tjmuse-flat.png')} accessibilityLabel={publisher?'OrstaLogic':'TJMuse'} resizeMode="contain" style={{width:publisher?size*1.5:size,height:size,tintColor}}/>;
}

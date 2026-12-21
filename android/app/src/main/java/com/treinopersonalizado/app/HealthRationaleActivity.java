package com.treinopersonalizado.app;

import android.os.Bundle;
import android.util.TypedValue;
import android.widget.ScrollView;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;

/**
 * Explicação de uso dos dados de saúde, que o Health Connect abre a partir da tela de permissões
 * (exigida por ele). Texto fixo, sem rede.
 */
public class HealthRationaleActivity extends AppCompatActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setTitle("Dados do relógio");
        TextView text = new TextView(this);
        int pad = (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, 20, getResources().getDisplayMetrics());
        text.setPadding(pad, pad, pad, pad);
        text.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        text.setText(
            "Como o Vigor Gym usa os dados do Health Connect\n\n"
            + "• Batimentos: a média e a máxima de cada treino, pelo horário dele.\n"
            + "• Sono: quanto você dormiu na noite anterior, no Início e no check-in do dia.\n"
            + "• Passos: os passos do dia, no Início.\n"
            + "• Atividades: para mostrar o que o relógio registrou.\n"
            + "• Gravar treinos: cada treino terminado vira uma sessão de musculação no Health Connect.\n\n"
            + "Os dados ficam no seu aparelho e nos backups que você fizer. Se você aceitar a cópia na conta "
            + "Google, o Android os inclui nela. O app não compartilha com ninguém. Dá para desligar a qualquer hora em "
            + "Perfil › Relógio ou nas permissões do Health Connect."
        );
        ScrollView scroll = new ScrollView(this);
        scroll.addView(text);
        setContentView(scroll);
    }
}
